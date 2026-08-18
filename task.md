# Feature: Omnidirectional exploration difficulty

**Request type:** Feature

> **Header note:** this H1 names the *in-flight slice*, not the whole effort. The whole effort —
> requested 2026-08-19 — is five slices turning the game from "hard-coded to drive +Z" into an
> exploratory, omnidirectional, progressively-harder, day/night world. See **Backlog** below for
> the other four. Retitle this H1 when the in-flight slice changes, matching the convention this
> file has used since `decisions.md` DEC-6.
>
> **The automation this repo's docs assume is not installed on this machine.** `AGENTS.md`,
> `HANDOFF.md`, and every entry in `TASKS.md`'s Done-Check Log reference
> `~/.claude/hooks/done-check-runner.js`, `~/.claude/workflow.md`, and a `PostToolUse` branch
> hook. None of `~/.claude/hooks/`, `~/.claude/workflow.md` exist on this machine — confirmed by
> listing `~/.claude/` directly. This is the "previous Claude setup" the user flagged as
> unmigrated. **Practical consequence:** done-checks must be run directly —
> `node --test tests/<slug>.donecheck.test.js` from the repo root — and their results hand-logged
> into `TASKS.md`'s Done-Check Log and `LOG.md`, in the same format the hook used to produce, since
> nothing will do it automatically. No branch auto-switching either — check
> `git rev-parse --abbrev-ref HEAD` before writing a branch into any doc (SCAR-5 still applies,
> now for a different reason).
>
> **Node blocker — resolved 2026-08-19, on the session that implemented Slice 1.** An earlier
> planning pass on this machine recorded Node **v18.13.0**, which predates `node:module`'s
> `registerHooks` (needs ~22.6+) and cannot run any done-check. Re-checked before Slice 1
> implementation started: `node --version` on this machine is actually **v24.19.0** — the earlier
> reading was stale or from a different machine/session. All 4 pre-existing done-checks
> (57 tests) and the new Slice 1 gate ran directly via `node --test` with no error. The
> `~/.claude/hooks/`-less environment is still real, though (see above): results below are
> hand-logged into `TASKS.md` and this file, not runner-generated.
>
> **Separately, `npm`/`npx` are broken on this machine** by a malformed global `~/.npmrc`
> (`script-shell=C:\Program Files\Git\bin\bash.exe`, unquoted, so npm parses it as two keys and
> then fails to spawn any script that shells out — postinstall scripts, `npx tsc`, `npx vite`).
> Worked around per-command by invoking the installed binaries directly with `node` (e.g.
> `node node_modules/typescript/bin/tsc --noEmit`, `node node_modules/vite/bin/vite.js build`)
> instead of through `npx`. `node_modules/` itself was copied from the already-installed sibling
> checkout rather than reinstalled, since `npm install`'s postinstall step hits the same spawn
> failure. Not fixed (it's a machine-wide config file, out of this arc's scope) — just routed
> around. Flagging so a future session doesn't waste time reinvestigating "why does npx fail here".

**Success criteria:**
- [ ] Obstacles and progressive difficulty scale with true exploration distance from the start
      line in **every** direction, not only +Z — today `chunkDifficulty(indexZ)` and
      `difficultyAt(distanceMetres)` key off +Z distance alone
- [ ] Fuel canisters generate and are reachable in every direction of travel, not only ahead
      along +Z — today `FuelField` maintains one linear chain that only ever extends when
      `vehicleZ` increases, so driving -Z, +X, or -X produces **zero** new canisters
- [ ] World generation stays seamless in every direction: no visible edge, no pop-in, no
      duplicate/teleporting content at chunk boundaries or on reversing through a revisited chunk
- [ ] Difficulty keeps rising the longer a run continues — obstacle density, fuel pressure, and
      the two new hazard types below all ramp with exploration distance and saturate rather than
      becoming impossible, mirroring the existing `DIFFICULTY_MAX` philosophy
- [ ] Two new hazard types exist: wildlife that **moves** (not static geometry, unlike trees) and
      lakes that **splash** on contact; both introduced only past an early safe distance and both
      scaling in frequency with difficulty
- [ ] A continuous day/night lighting cycle runs (dawn → noon → dusk → night → dawn), stays purely
      presentational (must not perturb the fixed-timestep physics or its determinism tests), and
      animal density is visibly higher at night than at the same distance in daytime
- [ ] Every slice ships its own red-then-green executable done-check under `tests/`, proven by
      running it directly (see header note — no runner exists to do this automatically)
- [ ] The existing behavioural suites (`tests/feature-*.donecheck.test.js`) and
      `bash .claude/checks/3d-build-check.sh` stay green throughout, once the Node blocker is
      resolved enough to run them at all
- [ ] `hill_climb_racer/` (2D reference) and everything already shipped (M1-M4, fuel/rollover
      GAMEOVER, progressive hills) stay untouched except where a slice explicitly says otherwise
- [ ] Second-brain docs (`task.md`, `TASKS.md`, `HANDOFF.md`, `LOG.md`, `decisions.md`,
      `DESIGN.md`) are updated at the end of **each** slice, not batched at the end of the arc

**Context:**

Why: the user's own words — "the game currently has obstacles and refuelling only in one
direction (fixed direction)" and wants both generated dynamically based on the direction the
player is actually headed, so the game feels exploratory rather than a single forced corridor.
They also asked for three specific things layered on top: (a) seamless omnidirectional
generation, (b) difficulty that keeps rising over time via denser/closer obstacles plus two new
hazard types (moving animals, splashing lakes) and tighter fuel, and (c) a Minecraft-like
day/evening/night visual cycle with more animals at night.

**Root cause, read from the source rather than assumed** (`hill_climb_racer_3d/src/`):
- `obstacles/ObstacleField.ts` and `terrain/TerrainManager.ts` already stream in **both** X and Z
  — the 2D-window fix from the original M2 bug is still in place. The direction bug is not in
  streaming; it is in what each system's *content* is keyed on.
- `core/difficulty.ts`: `difficultyAt(distanceMetres)` and `chunkDifficulty(indexZ)` both take a
  **Z-only** distance (`z - VEHICLE_START_Z` / the chunk's Z index). Driving in -Z or purely
  laterally never increases it, so obstacle density and terrain-height scaling never rise off the
  +Z line.
- `fuel/FuelField.ts` is architecturally a **single linear chain**: `planAhead()` only extends
  `while (this.lastPlannedZ < vehicleZ + FUEL_PLAN_AHEAD)`, and `FuelPlanner.planNextFrom` always
  returns `targetZ = z + distance` with `distance > 0`. There is no mechanism to plant a canister
  anywhere the chain doesn't march, so reversing or strafing off the chain's Z-progression yields
  no fuel at all — this is the sharpest version of "fixed direction" and the one most likely to
  strand a player who explores.
- `core/constants.ts`: `OBSTACLE_CHUNKS_LATERAL = 1` vs. terrain's `CHUNKS_LATERAL = 2` — obstacles
  populate a narrower sideways band than the terrain itself streams, a smaller asymmetry worth
  fixing in the same pass since Slice 1 already touches this window.
- `Game.furthestZ`, which drives the HUD's odometer/difficulty readout, is explicitly documented
  as "furthest **+Z**... monotonic... reversing should not wind the trip counter back" — correct
  for a one-directional game, wrong for an exploratory one.

Constraints (existing, still binding):
- Additive only — `hill_climb_racer/` (2D) stays untouched.
- `HeightSampler`/all placement logic samples the analytic field, never the rendered mesh
  (invariant 1); terrain normals stay analytic, never `computeVertexNormals()` (invariant 2);
  physics steps only from `Game`'s fixed-timestep accumulator (invariant 3); `VehiclePhysics`
  holds no Three.js scene objects (invariant 4); `WHEEL_OFFSETS` order stays load-bearing
  (invariant 5); new tuning constants land in `constants.ts` in the slice that consumes them
  (invariant 6). Full detail in `AGENTS.md` §4 / `DESIGN.md`.
- World content stays **deterministic per chunk/cell from `TERRAIN_SEED`** — never `Math.random()`
  — so reversing through a revisited chunk returns byte-identical content instead of reshuffling.
- Every slice needs a red-before-green done-check **and** a human browser confirmation (DEC-6);
  neither gate can judge whether an omnidirectional world actually *feels* explorable.
- User's process requirements for this arc specifically, restated as constraints: write done-checks
  and confirm them **red** before any implementation; build each slice as the smallest git diff
  that satisfies it; update the second-brain docs at the end of each slice, not in one batch at the
  end; run a manual no-slop pass (dead code, swallowed errors, needless validation/exception
  handling) after each slice's implementation, before calling it done.

Dependencies: `hill_climb_racer_3d` already has `three`, `simplex-noise`, `vite`, `typescript`
installed (`node_modules/` present). No new runtime dependency is anticipated for Slices 1-3;
Slice 4 (lakes/splash) and Slice 5 (day/night) are procedural geometry/shader work, matching the
existing "no imported assets" rule, so none is anticipated there either — confirm this holds once
each slice is actually designed in detail.

Branch state, as of 2026-08-19 (verified via `git rev-parse --abbrev-ref HEAD`, not read off any
doc, per SCAR-5): HEAD is `feature/game-ends-with-nofuelcondition`, which already carries the
completed progressive-hills-and-fuel-pressure work. `main`, `v2/3-DimensionalGame`,
`feature/obstacles-refuelling`, and a same-commit safety branch `backup/pre-rewrite-20260818` also
exist locally; `origin` has `main`, `v2/3-DimensionalGame`, `feature/obstacles-refuelling`, and
`feature/game-ends-with-nofuelcondition` pushed. Working tree is **not clean**: `.gitignore` has an
uncommitted edit that re-adds `.claude/task-state/` and `tests/.done-check-state/` as trackable
(removing the ignore rules DEC-4/DEC-6 relied on), and five generic onboarding docs
(`HOW-IT-WORKS.md`, `LIBRARIES-GUIDE.md`, `PACKAGE-GUIDE.md`, `PROJECT-ARCHITECTURE.md`,
`WORKFLOW-ARCHITECTURE.md`) are untracked — leftovers from the unmigrated setup, not from this
arc. Resolve deliberately before the first commit of this arc, per the existing branch-naming
warning in `HANDOFF.md`; this file does not decide it.

---

## Primary Task

### Slice 1 — Omnidirectional exploration difficulty (foundation) ✅ code + gate complete
**Belongs to:** new `TASKS.md` milestone **M8**. Everything else in this arc depends on this
slice, because obstacles, fuel, animals, and lakes will all key their density off whatever
"how far has the player explored" function this slice establishes.

**Status (2026-08-19):** implemented, gate green, prior suites green, build gate green.
**Human browser confirmation is still outstanding** — this session had no browser to drive the
game in; per `decisions.md` DEC-6 that gate is mandatory before the slice counts as fully done,
same as every prior milestone.
- **Delivered:** `explorationDistance(x, z)` added to `core/difficulty.ts` as the single radial
  source of truth; `difficultyAt`/`terrainHeightScaleAt` call sites (`HeightSampler.getHeight`,
  `Game.frame`'s HUD payload, `FuelField.planAhead`) all switched from a Z-only delta to it;
  `chunkDifficulty` now takes both chunk indices; `OBSTACLE_CHUNKS_LATERAL` raised 1 → 2 to match
  terrain's `CHUNKS_LATERAL`; `Game.furthestZ` replaced with a monotonic radial
  `furthestExplorationDistance` tracker. Step 6's re-tuning turned out to be **unnecessary**:
  `VEHICLE_START_X = 0`, so along a pure +Z drive (`x` held at 0) `explorationDistance` reduces to
  `|z - VEHICLE_START_Z|` — algebraically identical to the old Z-only law. The done-check's
  "straight +Z drive collapses to the old law exactly" test asserts this rather than re-deriving
  tuning constants that didn't need to move. `ui/Hud.ts` needed no change — it only renders the
  `distance`/`difficulty` numbers `Game` hands it, and doesn't derive them itself.
- **Gate:** `tests/feature-omnidirectional-difficulty.donecheck.test.js` — red baseline confirmed
  2026-08-19, **7/7 failing**, including a genuine cross-check failure (not an import crash) on the
  `chunkDifficulty` off-axis agreement test — see `TASKS.md` Done-Check Log. Green after
  implementation: **7/7**. Prior suites: **64/64** (57 pre-existing + 7 new). Build gate:
  `tsc --noEmit` clean, `vite build` succeeds, bundle **511,200 bytes** (was 510,983 bytes before
  this slice — the small growth is `explorationDistance` plus the wider obstacle window).
- **No-slop pass, 2026-08-19:** found and fixed one real issue — three call sites in the
  pre-existing `tests/feature-obstacles-fuel-and-difficulty-ramp.donecheck.test.js` called
  `chunkDifficulty(iz)` (the old 1-arg form). Against the new 2-arg signature that silently bound
  `iz` into the `indexX` parameter and left `indexZ` `undefined`, which floors to a constant
  difficulty of 1 via `NaN > 0` being false — the suite kept passing throughout only because a
  constant-difficulty obstacle set happens to be a prefix subset of the correct one (same seeded
  RNG stream, just fewer slots). Exactly the SCAR-6 pattern: a test that stayed green while quietly
  testing less than it used to. Fixed to `chunkDifficulty(0, iz)` / `chunkDifficulty(ix, iz)`
  (matching each call's actual `ix`), re-verified 64/64 green with the real per-chunk ramp back in
  play. No dead code, unhandled errors, or unnecessary validation found in the new production code.

- **Description:**
  1. Add a single pure helper, `explorationDistance(x, z)`, to `core/difficulty.ts` —
     `Math.hypot(x - VEHICLE_START_X, z - VEHICLE_START_Z)` — as the one source of truth for "how
     far the player has explored," so obstacle, fuel, and terrain difficulty cannot drift apart the
     way three independent Z-only reads could.
  2. Change `difficultyAt` and `terrainHeightScaleAt` to take this radial distance instead of a
     Z-only delta, updating every call site (`HeightSampler.getHeight`, `Game.frame`'s HUD payload,
     `FuelField.planAhead`).
  3. Change `chunkDifficulty` to take **both** chunk indices and compute the chunk-centre's radial
     distance, so `ObstacleField.build` and `ObstacleSpawner.footprintBlocked` keep reading
     *exactly* the same difficulty for the same chunk (they must never disagree, or a canister can
     land inside a tree again — the M4+fuel done-check already guards this and must stay green).
  4. Raise `OBSTACLE_CHUNKS_LATERAL` from `1` to `2` to match terrain's `CHUNKS_LATERAL`, removing
     the narrower obstacle window so trees/branches populate exactly as far sideways as the ground
     streams.
  5. Replace `Game.furthestZ` (explicitly Z-only and explicitly "not what the obstacle field scales
     with," per its own doc-comment) with a furthest-*radial*-exploration-distance tracker, still
     monotonic on backtrack, feeding the HUD's distance/difficulty readout.
  6. Re-tune `TERRAIN_DIFFICULTY_START_DISTANCE` / `_FULL_DISTANCE` / `DIFFICULTY_DISTANCE_SCALE`
     (all calibrated against the old Z-only law) against the new radial law, so a straight-forward
     +Z drive still ramps at the pace the browser-confirmed progressive-hills slice already tuned —
     this slice must not make the existing forward experience feel different, only make every other
     direction match it.

- **Done-check, restated:**
  - Driving the vehicle the same distance due -Z, due +X, due -X, and one diagonal all produce the
    same difficulty/terrain-scale/obstacle-density values as driving that distance due +Z (the
    direct regression test for the reported bug).
  - The opening safe zone is now a **disc** of the old start-distance radius around
    `(VEHICLE_START_X, VEHICLE_START_Z)`, byte-identical in every direction, not a Z band.
  - `chunkDifficulty(ix, iz)` and `ObstacleSpawner.footprintBlocked`'s internal difficulty read for
    the same chunk still agree exactly (regression on the existing no-canister-in-a-tree guarantee).
  - `OBSTACLE_CHUNKS_LATERAL === CHUNKS_LATERAL` and obstacles are present at the new lateral
    extent that were absent before.
  - A straight +Z drive reproduces the already-browser-confirmed late-descent-steepness and
    fuel-pace numbers from the progressive-hills slice within a small tolerance (proves the
    re-tuning in step 6 didn't silently change the forward game).
  - Prior suites (`feature-3d-vehicle-and-terrain-streaming`,
    `feature-obstacles-fuel-and-difficulty-ramp`, `feature-fuel-empty-and-rollover-game-over`,
    `feature-progressive-hills-and-fuel-pressure`) still pass once the Node blocker (see header
    note) is resolved enough to run them.
  - **Human browser gate:** reverse off the start line, or drive hard left/right instead of
    forward, for a couple of minutes each — the world should visibly get harder (denser trees,
    tighter terrain) at the same rate driving forward already does.

- **Files expected to change:** `src/core/{difficulty.ts,constants.ts,Game.ts}`,
  `src/obstacles/{ObstacleField.ts,ObstacleSpawner.ts}`, `src/terrain/HeightSampler.ts`,
  `src/fuel/FuelField.ts` (call-site only — the chain architecture itself is Slice 2),
  `src/ui/Hud.ts`; new `tests/feature-omnidirectional-difficulty.donecheck.test.js`.

---

## Backlog

### Slice 2 — Omnidirectional fuel field
**Belongs to:** new **M9**. The direct fix for "refuelling only in one direction" — the biggest
architectural change in the arc, since `FuelField` today is a single Z-marching chain, not a
field.

- **Description:**
  1. Add a new `FuelSpawner` (mirroring `ObstacleSpawner`'s shape) that deterministically decides,
     per fuel-chunk and local difficulty (from Slice 1's `explorationDistance`), whether a canister
     exists in that chunk and where — pure, seeded from `TERRAIN_SEED` plus chunk indices, no
     Three.js — replacing `FuelPlanner`'s single-direction march as the source of *placement*.
  2. Derive each chunk's spawn probability/spacing from the existing pace math
     (`FUEL_PLAN_CRUISE_SPEED` → `FUEL_PLAN_MAX_REQUIRED_SPEED`, `FuelModel.burnPerSecond`) so
     that, statistically, a straight drive in any direction sees canisters at intervals inside the
     same challenge/reach bounds `FuelPlanner` guarantees today for +Z — the property changes from
     an exact per-leg guarantee to a tuned statistical one, and that trade-off gets written into
     `DESIGN.md` explicitly rather than left implicit.
  3. Rewrite `FuelField` to stream a 2D chunk window around the vehicle (same shape as
     `ObstacleField`), building/retiring canisters like obstacles, replacing the
     `lastPlannedX`/`lastPlannedZ`/`isFirstLeg` chain state entirely.
  4. Keep both existing safety guarantees, ported to the new model: a canister never spawns inside
     a tree footprint (`ObstacleSpawner.footprintBlocked`), and it prefers the obstacle field's
     guaranteed clear lane (`freeLaneCentre`) at its Z.
  5. Guarantee the immediate vicinity of `(VEHICLE_START_X, VEHICLE_START_Z)` always has an easily
     reachable canister in every direction, so a player who reverses or strafes off the corridor on
     turn one is never instantly stranded.
  6. Update `Game.restart()` / `FuelField.reset()` for the chunk-streamed model — clear and rebuild
     the window like `TerrainManager`/`ObstacleField` do, rather than resetting chain state that no
     longer exists.

- **Acceptance:**
  - Simulated straight-line drives in each of the 4 cardinal directions and 2 diagonals encounter a
    comparable number of canisters over the same distance, and none run the tank dry with zero
    reachable canister on the current heading.
  - Fuel chunks stream/retire like obstacle chunks: active count stays bounded while travelling,
    and a retired-then-revisited chunk returns byte-identical placement (determinism regression).
  - No canister spawns inside a tree footprint, in any direction.
  - Reversing immediately from the start finds a reachable canister before a realistic pace would
    empty the tank.
  - **User confirms in browser:** driving backward or sideways from the start still finds fuel
    ahead in whichever direction they're headed, with the same "have to push for it" tension
    driving forward already has.
- **Estimated scope:** Large — this is the riskiest slice; `FuelPlanner`'s role narrows to a pure
  distance/pace calculator (or is retired outright) while `FuelSpawner`/rewritten `FuelField` take
  over placement, and every fuel-touching done-check needs re-writing, not just extending.
- **Dependencies:** Slice 1 (needs `explorationDistance`/the fixed `chunkDifficulty` signature).
- **Files affected:** new `src/fuel/FuelSpawner.ts`; rewritten `src/fuel/FuelField.ts`; edits to
  `src/fuel/FuelPlanner.ts` (narrowed or retired — decide at implementation time),
  `src/core/constants.ts` (new `FUEL_CHUNK_*` block), `src/core/Game.ts`; likely-renamed fuel
  done-checks.

### Slice 3 — Moving animals
**Belongs to:** new **M10**, part 1 of the "new hazard types" ask (principle b).

- **Description:**
  1. Add an `'animal'` obstacle kind in `obstacles/collision.ts` with its own footprint radius and
     a **soft** collision response — scrubs speed like a branch, does not hard-stop like a tree,
     since grazing wildlife should read as a penalty, not a wall.
  2. Give each animal a deterministic wander/patrol motion as a pure function of elapsed time and
     its own seed (e.g. a bounded back-and-forth walk near its spawn point) — no physics engine,
     matching the existing "no engine" invariant.
  3. Extend obstacle spawning (new `AnimalSpawner` or an addition to `ObstacleSpawner`) to place
     animals at a density that rises with Slice 1's exploration-distance difficulty, introduced
     only past a threshold distance so the opening area stays exactly as approachable as today.
  4. Extend `ObstacleField` to update animals' `InstancedMesh` transforms every frame from the
     wander function — the one genuinely new per-frame rendering behaviour this slice needs, since
     trees/branches are placed once and never move.
  5. Wire animal collisions through the existing `ObstacleQuery.queryBlocking` path so a hit
     registers through the same `lastCollision`/`collisionCount` HUD plumbing trees and branches
     already use, rather than a parallel system.
  6. Cap animal density (mirroring `OBSTACLE_MAX_PER_CHUNK`) so the hazard saturates instead of
     becoming an impossible gauntlet, consistent with the existing `DIFFICULTY_MAX` philosophy.

- **Acceptance:**
  - Animals appear only past the configured introduction distance, in every direction (inherits
    Slice 1's radial difficulty).
  - An animal's world position visibly changes between frames under a fixed seed and elapsed time
    (movement, not static placement).
  - Density rises with exploration distance and saturates at a cap.
  - Hitting an animal scrubs speed without a hard stop; a tree in the same run still stops the
    vehicle dead — the two remain distinguishable.
  - Deterministic per chunk/seed; no animal spawns inside a tree footprint.
  - **User confirms in browser:** animals visibly wander, appear more often the further they
    explore, and hitting one feels different from hitting a tree.
- **Estimated scope:** Medium.
- **Dependencies:** Slice 1 (density input). Independent of Slice 2.
- **Files affected:** new `src/obstacles/AnimalMotion.ts` (pure wander function) and/or
  `AnimalSpawner.ts`; edits to `src/obstacles/{collision.ts,ObstacleField.ts}`,
  `src/core/constants.ts` (`ANIMAL_*` block); possibly `src/vehicle/VehiclePhysics.ts` if the
  scrub response needs its own factor distinct from a branch's.

### Slice 4 — Splashing lakes
**Belongs to:** new **M10**, part 2 of the "new hazard types" ask (principle b).

- **Description:**
  1. Add a deterministic, seeded lake-placement function (own module, analogous to
     `HeightSampler` but for water, not height) deciding whether a region contains a lake and its
     centre/radius.
  2. **Design decision to make explicitly before coding, not assume:** whether the vehicle can
     drive through a lake (with a drag penalty) or must route around it like a tree. Either is
     defensible; leaving it implicit is what this repo's own `scars.md`/DESIGN.md conventions warn
     against.
  3. Render each lake as a flat water-plane mesh sitting at a locally-sampled water level, streamed
     on the same 2D chunk window as terrain via a new `WaterField` (mirroring `ObstacleField`'s
     build/retire lifecycle) so lakes appear/disappear seamlessly with the rest of the world.
  4. Add a splash trigger: crossing into a lake footprint above a speed threshold spawns one
     short-lived procedural particle/mesh burst (no imported assets) that despawns after a fixed
     lifetime — exactly once per entry, not once per frame.
  5. Tie lake frequency/size to Slice 1's exploration distance, so lakes are part of "harder over
     time," saturating like obstacle density rather than growing unbounded.
  6. Implement whatever consequence step 2 decided (drag while submerged, or a footprint-blocking
     hazard like a tree), wired through the same collision/HUD plumbing as other obstacles rather
     than a one-off special case.

- **Acceptance:**
  - Lake presence is deterministic per region and streams/retires like terrain.
  - Lake frequency/size rises with exploration distance and saturates.
  - Entering a lake above the speed threshold spawns exactly one splash burst per entry, which
    despawns.
  - The step-2 consequence is measurable (e.g. a real speed delta at matched throttle in water vs.
    dry ground) and does not silently double as a second, undocumented collision rule.
  - **User confirms in browser:** lakes are visibly water, produce a splash on contact, and the
    world reads as more hazardous with distance.
- **Estimated scope:** Medium-Large — the design decision in step 2 has to land before scope can be
  pinned down further.
- **Dependencies:** Slice 1 (density input). Independent of Slices 2-3.
- **Files affected:** new `src/water/{WaterSampler.ts,WaterField.ts,Splash.ts}`; edits to
  `src/core/{constants.ts,Game.ts}`, `src/vehicle/VehiclePhysics.ts` (if drag), or
  `src/obstacles/collision.ts` (if blocking).

### Slice 5 — Day/night cycle with nocturnal animal density
**Belongs to:** new **M11**, the visual-interest ask (principle c).

- **Description:**
  1. Add a pure `DayNightCycle` module: a phase in `[0, 1)` derived from real elapsed play time via
     a configurable `DAY_LENGTH_SECONDS`, plus helpers mapping phase to sun elevation/azimuth,
     sky top/bottom colour, hemisphere colour, and an `isNight` signal with a soft dawn/dusk band —
     not a hard cut.
  2. Replace the fixed `SUN_DIRECTION`/`SUN_COLOR`/`SUN_INTENSITY`/`SKY_TOP_COLOR`/
     `SKY_BOTTOM_COLOR`/`HEMI_*` constants with phase-driven values computed per frame in
     `Lighting.update`/`Sky.update`; the old constants become the *named* reference points (dawn,
     noon, dusk, midnight) the cycle interpolates between, not dead code.
  3. Re-check shadow-frustum behaviour at low sun angles (dawn/dusk) and near-absent light
     (midnight) — `SHADOW_FRUSTUM_HALF_SIZE`/bias were tuned for one fixed elevation and must not
     degrade to a broken or NaN frustum anywhere in the cycle.
  4. Advance the cycle from `Game.frame` by real elapsed time, same as camera/sky today —
     presentation-only, never through the fixed-timestep physics accumulator, so it cannot affect
     determinism.
  5. Extend Slice 3's animal density with a night multiplier read from the cycle's `isNight` state.
  6. Pick a `DAY_LENGTH_SECONDS` short enough to browser-verify a full cycle in one sitting while
     not reading as jarring or strobing.

- **Acceptance:**
  - Cycle phase is a pure function of elapsed time and wraps correctly; sampled dawn/noon/dusk/
    midnight colours and sun elevation match the intended palette.
  - Shadows stay sane (no degenerate/NaN frustum) across the full cycle.
  - Animal density at night measurably exceeds density at the same distance in daytime by the
    configured multiplier.
  - The existing fixed-timestep determinism test still passes bit-for-bit with the cycle running —
    proves it stayed presentation-only.
  - **User confirms in browser:** sky/lighting visibly shifts morning → evening → night → morning
    over one cycle, and more animals are visible at night.
- **Estimated scope:** Medium.
- **Dependencies:** Slice 3 (for the night-density multiplier); otherwise independent.
- **Files affected:** new `src/core/DayNightCycle.ts`; edits to `src/scene/{Sky.ts,Lighting.ts}`,
  `src/core/{constants.ts,Game.ts}`, Slice 3's animal spawner.

---

## Prior Completed Slice

### Difficulty tuning — steeper late hills and wider fuel legs ✅
**Belongs to:** `TASKS.md` M4/M6 difficulty progression. Complete and browser-confirmed
2026-08-03 23:42 IST ("its great") — superseded as the in-flight slice by Slice 1 above, which
re-tunes its Z-only constants for the new radial law without changing the forward-drive feel.
- **Delivered:** the opening ~600m stayed byte-identical; terrain height/grade ramped smoothly to
  1.6x at 4.4km; fuel pace rose 16→22 m/s; slope resistance became the physical
  `g * grade / sqrt(1 + grade²)` projection.
- **Gate:** `tests/feature-progressive-hills-and-fuel-pressure.donecheck.test.js` — red baseline
  2026-08-03 23:12 (3/6 failing), final `verify` PASS 2026-08-03 23:44 (9/9). Kept on disk as the
  regression suite for terrain/fuel progression; Slice 1 must keep it green.

---

## Prior Slice

### M6a — Fuel-empty and rollover game over, with restart ✅
**Belongs to:** `TASKS.md` **M6**. Complete and browser-confirmed 2026-08-03 22:22 IST ("the game
is great"). Fuel-empty or an 80°/0.8s sustained topple now ends the run into a latched
`GameState`; Restart resets physics/fuel/pickup-chain/HUD in place.
- **Gate:** `tests/feature-fuel-empty-and-rollover-game-over.donecheck.test.js` — 8/8 PASS
  2026-08-03 22:18. Untouched by this arc except that Slice 2 must keep its fuel-reset assertions
  meaningful against the new chunk-streamed `FuelField`.

---

## Completed

### M4 + fuel — Obstacles, jump, and predictive fuel placement ✅
Trees/branches, `Space` jump as a suspension velocity injection, `FUEL_MAX`/burn ported from
`physics.py`, and the original Z-marching predictive fuel placement — the system Slice 2 replaces.
- **Gate:** `tests/feature-obstacles-fuel-and-difficulty-ramp.donecheck.test.js` — 20/20 PASS
  2026-08-03 21:38 (grown to 24/24 after review). Slices 1-2 will substantially rewrite what this
  suite exercises; keep it as the historical record of the +Z-only behaviour being replaced.

### M2 + M3 — Terrain streaming, then a drivable vehicle ✅
`TerrainManager`'s 2D streaming window, `VehiclePhysics`'s four-corner suspension, and the
heading-relative chase camera. Foundation everything else in the game, including this arc, builds
on.
- **Gate:** `tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js` — 16/16 PASS
  2026-08-03 20:46.

### M1 — Scaffold + static lit world + chase camera ✅ (code complete, gate retro-fitted)
Analytic terrain normals, recentring shadow frustum. No bespoke gate — covered indirectly by M2+M3
and the build check (see `scars.md`, no separate scar for this, just recorded precedent).

---

## Backlog (carried over from the original 3D rewrite, unrelated to this arc)

### M5 — Camera rigs + Shift+Tab switching
- **Description:** Cockpit and orbit-cinematic rigs sharing one live camera, cycled by Shift+Tab
  with a gsap-eased blend, `C` as a co-equal binding from day one.
- **Estimated scope:** Medium. **Dependencies:** M3 (done).

### M6 — HUD + game state (START, fell-off-world)
- **Description:** START screen and fell-off-world GAMEOVER; fuel-empty/toppled already ship.
- **Estimated scope:** Small (was Medium — most of M6 is done). **Dependencies:** none outstanding.

### M7 — Final polish + production build
- **Description:** Optional bloom/vignette (ships inside `three`), dev tools DEV-gated, production
  build re-verified.
- **Estimated scope:** Medium. **Dependencies:** M6.

These three are pre-existing, user-approved backlog from the original 3D rewrite (`decisions.md`
DEC-6) and are independent of the omnidirectional-world arc above. Not reprioritised by this
planning pass — sequencing between "finish M5-M7" and "build Slices 1-5" is the user's call.

---

## Progress

**Status:** Omnidirectional exploration arc — **Slice 1 (M8) code + gate complete, browser
confirmation outstanding. Slices 2-5 (M9-M11) remain backlog, broken down and ready to start.**
**Breakdown written:** 2026-08-19. **Slice 1 implemented:** 2026-08-19.

**Blockers, updated 2026-08-19 (Slice 1 implementation session):**
1. No `~/.claude/hooks/`, no `~/.claude/workflow.md` on this machine — still true. Done-checks run
   via plain `node --test` and are hand-logged into `TASKS.md`'s Done-Check Log (see header note).
2. ~~Node here is v18.13.0...~~ **Resolved — was stale.** This machine's actual Node is
   **v24.19.0**; `registerHooks` works and every done-check (old and new) runs directly. See the
   header note's replacement entry for the full correction, plus a separately-discovered `npm`/
   `npx` breakage (unrelated malformed global `.npmrc`) and how it was routed around.
3. Uncommitted working-tree state predates this arc (a reverted `.gitignore` edit, five untracked
   generic onboarding docs) — confirmed **still not touched by Slice 1's diff**. It lives in the
   user's own working checkout, outside the isolated worktree this slice was built in, and remains
   the user's to resolve.

**Human browser gate for Slice 1 (per decisions.md DEC-6) is the next action**, not more code:
reverse off the start line, or drive hard left/right instead of forward, for a couple of minutes
each, and confirm the world visibly gets harder (denser trees, tighter terrain) at the same rate
driving forward already does. Slice 2 (omnidirectional fuel field, M9) is next in the backlog once
that confirmation lands.

Prior arc's evidence (M1-M4, fuel/rollover, progressive hills) is preserved above under
**Prior Completed Slice** / **Prior Slice** / **Completed** rather than restated here.
