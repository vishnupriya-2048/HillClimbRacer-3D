# Handoff

## Current State
- **Branch**: built on `worktree-omnidirectional-exploration`, an isolated worktree off
  `feature/game-ends-with-nofuelcondition` (per this session's isolation requirement). Read the
  real branch from `git rev-parse --abbrev-ref HEAD`, not this line — SCAR-5 still applies.
- **Last Updated**: 2026-08-19 00:41 IST

> **Branch question: resolved 2026-08-03 20:45.** For history, since `scars.md` SCAR-5 records
> how it drifted: three names were in play — `feature/3d-scaffold-lit-terrain-chase-camera`
> (auto-created by the `PostToolUse` branch hook from an early `task.md` heading, local only),
> `feature/3d-vehicle-and-terrain-streaming` (implied by the later heading and recorded all over
> the done-check log, but never actually created), and `v2/3-DimensionalGame` (what DEC-2
> designates, and the pushed one). All three tips sat at the same commit `3c72b6d`, so switching
> was zero-risk and the working tree carried over intact. M1–M3 were committed to
> **`v2/3-DimensionalGame`** per DEC-2. Nothing has been pushed.
>
> Read the branch from `git rev-parse --abbrev-ref HEAD`, not from this file.

## What Changed Recently

- **Omnidirectional exploration difficulty (M8, Slice 1 of 5) is code-complete and gate-green;
  human browser confirmation is outstanding.** The user reported "obstacles and refuelling only
  work in one direction (fixed direction)" — read from source, the actual cause was three
  independent Z-only distance reads (`difficultyAt(z - VEHICLE_START_Z)`) that never rose driving
  -Z or laterally. Fixed with a single radial `explorationDistance(x, z)` in `core/difficulty.ts`
  that terrain scale, `chunkDifficulty` (now both chunk indices), fuel pace, and the HUD odometer
  all read instead. `OBSTACLE_CHUNKS_LATERAL` raised 1 → 2 to match terrain's window. Full detail,
  evidence, and the no-slop finding (three stale test call sites that were silently testing a
  degraded case) are in `decisions.md` DEC-9 and `task.md`'s Slice 1 status block. Gate: new
  `tests/feature-omnidirectional-difficulty.donecheck.test.js` 7/7, full regression 64/64, build
  511,200 bytes. **This arc has 4 more slices** (omnidirectional fuel field, moving animals,
  splashing lakes, day/night cycle) — see `task.md`'s Backlog section for their 6-step briefs.
- Two environment corrections, both flagged in `task.md`'s header note: this machine's Node is
  v24.19.0 (an earlier planning pass had recorded a stale v18.13.0 that would have blocked every
  done-check), and `npm`/`npx` are broken by a malformed global `.npmrc` — worked around by
  invoking installed binaries directly with `node` instead of through `npx`.

- **Progressive hills/fuel pressure is complete and browser-confirmed.** The first 600m retains
  the exact original terrain; height/grade then rises smoothly to 1.6x at 4.4km. Measured late
  descents are 62.4% steeper. Required fuel pace rises 16 -> 22m/s and flat fuel legs widen
  208 -> 303.75m while staying below the 337.5m maximum range.
- Uphill/downhill force now uses the natural gravity projection
  `g * grade / sqrt(1 + grade^2)`, bounded by gravity. On a 0.45 grade, the measured two-second
  speed is 13.99m/s versus 25.33m/s on flat ground.
- New gate is **9/9 PASS**, prior suites **48/48 PASS**, build **510,983 bytes**, and the user
  browser verdict at 23:42 IST was **"its great"**.

- **Fuel-empty and rollover GAME OVER are complete and browser-confirmed.** Fuel reaching zero
  ends the run immediately; a chassis held past 80 degrees from world-up for 0.8 continuous
  seconds ends it as toppled. The final scene freezes behind an accessible overlay with the
  reason, distance, and Restart button. Restart resets physics, input, fuel, deterministic pickup
  chain, timers, odometer, HUD, and camera without reloading.
- New gate `tests/feature-fuel-empty-and-rollover-game-over.donecheck.test.js` is **8/8 PASS**;
  prior suites are **40/40 PASS**; production build passes at **510,746 bytes**. User browser
  verdict at 22:22 IST: **"the game is great"**.
- M4 obstacles/jump/fuel is now browser-confirmed. M6 remains partial: the requested fuel/topple
  GAMEOVER and restart loop are done; START and fell-off-world are still backlog work.

- The 3D rewrite is **partially built**: M1–M4 are done, plus fuel/difficulty and the
  fuel/topple portion of M6. Camera switching, START, and fell-off-world remain.
- **`WHEEL_OFFSETS` is exported from `VehiclePhysics` and its order is load-bearing.**
  `Vehicle.update()` maps `getWheelCompressions()[i]` onto `wheels[i]`. Never re-declare those
  offsets locally — a divergent order animates the wrong corner of the car with no crash and
  no type error. (A duplicate copy in `Vehicle.ts` was removed at 14:51.)
- **Camera now follows the car's heading** (round-2 browser fix, 14:45). `ChaseCamera` had a
  world-axis offset, so the POV pointed one fixed direction while the car turned out of frame.
  Now heading-relative, **yaw only** — pitch/roll are deliberately discarded so the horizon
  stays level, guarded by a test asserting the camera's right-vector stays horizontal.
  A true first-person cockpit view is still M5.
- **Browser check round 1 found 2 real bugs the gates had passed over** — fixed at 14:31:
  - *The world had a lateral boundary.* Streaming was Z-only with each chunk spanning a fixed
    `X ∈ [-120,+120]`, so steering off the line drove into empty space. Chunks are now indexed
    on both axes with a 2D window (`CHUNKS_LATERAL = 2`, sized against fog distance).
  - *Left/right steering was mirrored.* The chase camera looks toward +Z, so screen-right is
    world **-X**, but `heading += steer` drove toward +X.
  - **The steering bug had *passed* the done-check**, because the assertion said
    `steer=+1 → +X` — it encoded the bug as the requirement. Rewritten from the player's
    point of view and verified to fail when the bug is reintroduced. Treat this as the
    standing warning about tests written from the implementation instead of the requirement.
- **Browser check round 3: PASSED** (user, 2026-08-03 20:45 — "looks good"). M2+M3 is confirmed
  playable. Rounds so far: round 1 (14:31) found the terrain boundary + mirrored steering;
  round 2 (14:45) found the fixed-direction camera; round 3 clean. M1–M3 are now committed.
- An earlier no-slop pass (14:10) fixed 3 defects in the same slice: a one-step-stale
  `grounded` read that cost control on landing, a floor clamp comparing against pre-move
  ground heights, and an `InputManager` `target` parameter whose blur listener was
  hard-wired to `window`.
- The 2D game's docs were corrected from `arcade` to `pygame` (D1, completed 14:32) — they had
  been wrong about the library since before this branch. `QUICKSTART.md` was missed on the
  first pass and D1 was briefly ticked while still wrong; closed by re-grep, not by re-reading
  the fix list. See `scars.md` SCAR-2.
- M1–M3 are committed on `v2/3-DimensionalGame`; M4/fuel is committed and published on
  `feature/obstacles-refuelling`. This GAMEOVER slice is ready for its requested child branch.

## Critical Knowledge

**Read `task.md` first.** It holds the live milestone breakdown (M1–M7 + D1), what each
one's acceptance criteria are, and which are done.

- **The `task.md` H1 is load-bearing.** `~/.claude/hooks/lib/task-slug.js` only recognises
  `Feature|Bugfix|UI|Docs|Refactor|Perf|Fix|Chore|Style|Test`. A heading like `# Task: …`
  makes `done-check-runner.js` exit **0 silently** and gate nothing at all — it looks like
  a pass. Retitle the H1 to name the in-flight slice whenever the slice changes, and
  re-check that `init` actually reports `RED-BASELINE-OK`.
- **Physics ground truth is analytic, not the mesh.** `HeightSampler.getHeight/getNormal`
  is sampled by both the terrain mesh and the suspension. Never raycast the rendered
  geometry: chunks are created and disposed constantly and physics must not care.
- **Never use `computeVertexNormals()` on a terrain chunk.** Normals come from the
  sampler so a vertex on a shared chunk edge gets an identical normal from either side.
  Per-chunk averaging lights every seam up as a visible crease.
- **Physics must only ever be stepped from `Game`'s fixed-timestep accumulator.** The
  spring constants are tuned for a fixed dt; raw frame deltas under-damp at 30fps and
  over-stiffen at 144Hz.
- **`VehiclePhysics` must stay free of Three.js scene objects** (no `Mesh`, no renderer).
  That is the only reason the done-check can exercise it headlessly. `Vehicle` owns visuals.
- **`CHASSIS_CLEARANCE` is declared but unused until M4.** Deliberate: M4's log-clearance
  test needs it, and fixing vehicle geometry in M3 stops M4 from forcing an M3 redo.
- The done-check imports the real `.ts` source via Node 24 type-stripping, with a
  `registerHooks` resolver that (a) retries extensionless relative imports with `.ts` and
  (b) anchors bare specifiers into `hill_climb_racer_3d/node_modules`. Repo root has no
  `node_modules` and does not need one.
- **`bash` in PowerShell here resolves to WSL, which has no `/bin/bash`.** Run
  `.claude/checks/3d-build-check.sh` through Git Bash instead.
- No automated suite exists for the 2D game; verification there is still manual.

## Next Step

**Human browser confirmation of M8** (decisions.md DEC-6) — reverse off the start line, or drive
hard left/right instead of forward, for a couple of minutes each, and confirm the world visibly
gets harder (denser trees, tighter terrain) at the same rate driving forward already does. This
implementation session had no browser available.

After that lands: **M9 — omnidirectional fuel field** (`task.md` Slice 2), replacing `FuelField`'s
single +Z chain with a chunk-streamed field so refuelling works in every direction the way M8 made
difficulty work. M5 (camera rigs) remains backlog and is independent of this arc — sequencing
between them is the user's call, per `task.md`'s note on the pre-existing M5-M7 backlog.

## Related Files
- `task.md` - **live milestone breakdown and acceptance criteria (read first)**
- `.claude/plans/3d-rewrite-plan.md` - approved architecture for the 3D rewrite
- `.claude/plans/3d-rewrite-execution-plan.md` - milestone order, risk mitigations, gates
- `.claude/checks/3d-build-check.sh` - build-level gate
- `tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js` - M2+M3 behavioural gate
- CLAUDE.md - project docs, both stacks
- DESIGN.md - architecture of the 2D and 3D games
- LOG.md - full change log (hand-written entries are the readable ones)
- decisions.md - running decision log (read latest entry first)
- scars.md - what went wrong and why
