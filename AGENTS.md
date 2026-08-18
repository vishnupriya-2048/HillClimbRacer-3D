# Agents Notes — HillClimbRacerV1

Everything an agent needs to pick this repo up cold. Read this, then `HANDOFF.md` for live
state and `task.md` for the current slice.

**Last verified against the tree:** 2026-08-03 23:42 IST.

---

## 1. What this repo is

Two implementations of the same game, side by side:

| Dir | Version | Stack | State | Editable? |
|-----|---------|-------|-------|-----------|
| `hill_climb_racer/` | v1, 2D side-scroller | Python + **pygame** | Complete, playable | **No** — reference/fallback |
| `hill_climb_racer_3d/` | v2, 3D | TypeScript + Three.js + Vite | **M4 done; M6 partial + tuned difficulty** | Yes — active work |

The 2D game uses **pygame**, not arcade, whatever older docs implied (`scars.md` SCAR-2).
`COMPLETE_PROMPT.md` still specifies Arcade because it is the original *spec*; the build
diverged from it and the file is banner-marked as historical.

## 2. Run and verify

```bash
# 2D (reference only)
cd hill_climb_racer && pip install -r requirements.txt && python main.py

# 3D (active)
cd hill_climb_racer_3d && npm install
npm run dev        # dev server
npm run build      # tsc --noEmit && vite build
```

**3D controls:** `W`/`↑` throttle · `S`/`↓` brake+reverse · `A`/`←` `D`/`→` steer ·
`Q`/`E` lean (airborne only) · `Space` jump. Fuel/topple GAMEOVER and Restart are live;
camera switching, START, and fell-off-world remain.

### The two gates

```bash
node ~/.claude/hooks/done-check-runner.js verify   # behavioural, per-slice
bash .claude/checks/3d-build-check.sh              # typecheck + prod build + bundle floor
```

- Run the second through **Git Bash**. `bash` from PowerShell here resolves to WSL, which has
  no `/bin/bash` and fails with a confusing `execvpe` error.
- The check script resolves paths from its own location, so it runs correctly from any cwd.
- Current status: **16/16 PASS, exit 0**; build PASS, bundle 491,801 B (2026-08-03 20:38).
- **Neither gate can judge whether the game feels right.** Milestones are additionally gated on
  a human browser check (`decisions.md` DEC-6). Three real bugs have been found by eye that the
  gates passed clean — do not self-certify gameplay.

The 2D game has **no** automated suite. Verification there is running it and playing.

## 3. Before starting any non-trivial change

Follow the global guided-build pipeline (`~/.claude/workflow.md`). Three failure modes have
already cost real work here:

1. **An approved plan is not a breakdown and not a gate** (SCAR-3). Work was started twice off
   an approved architecture plan with no `task.md` and no red done-check, and reverted both times.
2. **A silent `exit 0` from the done-check runner means the gate is doing nothing** (SCAR-4), not
   that it passed. `task.md`'s H1 must use a type from
   `Feature|Bugfix|UI|Docs|Refactor|Perf|Fix|Chore|Style|Test`, or
   `~/.claude/hooks/lib/task-slug.js` returns `null` and every gate keyed off it fails **open**.
   A real baseline prints `DONE-CHECK: red baseline confirmed` and writes `RED-BASELINE-OK` to
   `TASKS.md` plus a state file in `tests/.done-check-state/`. Check for one of those artifacts.
3. **Write assertions from the requirement, not the implementation** (SCAR-6). The mirrored-steering
   bug shipped *through a green gate* because the test asserted `steer=+1 → +X`, which was the
   bug restated. Phrase assertions as what the player should experience.

## 4. Architecture invariants — breaking these causes expensive bugs

Full rationale in `DESIGN.md`; the short version:

1. **Physics samples `HeightSampler`, never the rendered mesh.** Chunks are created and disposed
   constantly; physics must not care. No raycasting terrain geometry, ever.
2. **Terrain normals come from `HeightSampler.getNormal()` — never `computeVertexNormals()`.**
   Per-chunk averaging only sees that chunk's triangles, so a vertex on a shared edge gets a
   different normal either side and every seam lights up as a visible crease.
3. **Physics is stepped only from `Game`'s fixed-timestep accumulator** (`FIXED_DT = 1/120`).
   The spring constants are tuned for a fixed dt; raw frame deltas under-damp at 30fps and
   over-stiffen at 144Hz.
4. **`VehiclePhysics` imports no Three.js scene objects** — no `Mesh`, no renderer, only math
   types. That is the only reason the done-check can exercise it headlessly. `Vehicle` owns visuals.
5. **`WHEEL_OFFSETS` order is load-bearing.** Exported from `VehiclePhysics`; `Vehicle.update()`
   maps `getWheelCompressions()[i]` onto `wheels[i]`. Never re-declare it locally — a divergent
   order animates the wrong corner with no crash and no type error.
6. **Constants live in `constants.ts`**, added in the milestone that consumes them.

## 5. Per-frame data flow

`Game.frame(now)` — see `src/core/Game.ts`:

```
clamp frame time (MAX_FRAME_TIME)
  ↓
VehicleInput.sample()                  once per frame, not per step
  ↓
while (accumulator >= FIXED_DT):       fixed-step simulation
    VehiclePhysics.update(FIXED_DT, controls)
        sampleGround()                 4 wheel anchors → groundHeights
        applySuspension()              springs + gravity; sets `grounded`
        applyDrive()                   throttle/brake/slope/steer  ← reads `grounded`
        integratePosition()            translate, re-sample, floor clamp
        updateAttitude()               pitch/roll (terrain) or free pitch (airborne)
        updateFlipState()              FLIP_GRACE_TIME timer → `flipped`
  ↓
TerrainManager.update(x, z)            2D streaming window
Vehicle.update(physics)                copy pose + wheel compressions to meshes
followTarget ← position AND quaternion
ChaseCamera.update(...)                yaw-only, damped
Lighting.update(followTarget)          recentre shadow frustum
Sky.update(cameraPos)
SceneSetup.render()
```

**Order inside `update()` matters.** `applySuspension` must precede `applyDrive`, because it
computes the `grounded` flag that gates throttle and steering. Reversing them gates this step's
input on last step's contact — a one-step-late bug felt as a stutter on landing.

## 6. Module map

**World convention: travel is +Z, X is lateral, Y is up. `heading = 0` faces +Z.**

| File | Responsibility | Notes for editors |
|---|---|---|
| `core/Game.ts` | Orchestrator, fixed-step loop | The only place that steps physics |
| `core/constants.ts` | All tuning | Ported 2D values carry their source + conversion |
| `core/InputManager.ts` | Held-key set | Uses `event.code` (layout-independent); clears on blur |
| `scene/SceneSetup.ts` | Renderer, camera, resize | ACES tone map + sRGB + PCF soft shadows |
| `scene/Lighting.ts` | Sun + hemisphere fill | Shadow frustum recentres on target each frame |
| `scene/Sky.ts` | Gradient skydome | Follows camera; no texture assets |
| `terrain/HeightSampler.ts` | **Ground truth** height/normal | Pure, deterministic, analytic |
| `terrain/TerrainChunk.ts` | One 200×200m mesh | World-space verts; `TerrainChunk[ix,iz]` |
| `terrain/TerrainManager.ts` | 2D streaming window | `update(x, z)`; disposes geometry on retire |
| `vehicle/VehiclePhysics.ts` | 4 spring-dampers, attitude, flip | **No scene objects** |
| `vehicle/Vehicle.ts` | Procedural meshes | Reads physics; owns no simulation state |
| `vehicle/VehicleInput.ts` | Keys → `VehicleInputState` | Physics never sees a keycode |
| `camera/ChaseCamera.ts` | Third-person rig | Heading-relative, **yaw only** |
| `utils/MathUtils.ts` | `clamp`, `smoothingFactor`, `smoothstep`, `mulberry32` | — |

## 7. Deliberately-unconsumed code (do not delete as dead)

| Symbol | Consumed by | Why it exists now |
|---|---|---|
| `CHASSIS_CLEARANCE` | M4 | Vehicle geometry fixed in M3 so obstacle work can't reopen it |
| `VehiclePhysics.flipped` | M6 | Simulation property, not UI; asserted by the done-check |

## 8. When docs and code disagree

**The code wins.** `requirements.txt` and actual `import` statements are ground truth; get the
branch from `git rev-parse --abbrev-ref HEAD`, never from a doc. Verify before "correcting" a
doc — **including when a checklist or hook tells you to.** A no-slop run once demanded the
arcade/pygame fix in the wrong direction, which would have corrupted the one file that was right
(SCAR-2). Close any doc-wide rename by **re-running the search**, not by re-reading your fix list.

## 9. Known-unresolved

- **Remaining scope.** M5 camera switching is next. M6 still needs START and fell-off-world;
  fuel-empty/toppled GAMEOVER and Restart are complete.
- **`.claude/task-state/`** is hook-generated; it probably belongs in `.gitignore`.

## 10. Where context lives

| File | Use |
|---|---|
| `task.md` | Live slice: breakdown, acceptance criteria (**read first**) |
| `HANDOFF.md` | Current state, next step, branch warning |
| `DESIGN.md` | Architecture and the reasoning behind it |
| `TASKS.md` | Milestone checklist + Done-Check Log |
| `decisions.md` | Why things are this way (latest entry is self-contained) |
| `scars.md` | What went wrong before, and the rule derived from it |
| `.claude/plans/` | 3D architecture plan + milestone execution plan |
| `.claude/checks/` | The build-level gate script |
