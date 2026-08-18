# Tasks

**Active:** Omnidirectional exploration arc (M8–M11) — see `task.md` for the full breakdown,
6-step briefs, and acceptance criteria. This file tracks milestone status; `task.md` holds the
detail. The original 3D rewrite (M1–M7) is below it, mostly delivered; M5–M7 remain backlog and
are independent of M8–M11.

## Omnidirectional exploration arc (added 2026-08-19)

Requested by the user: obstacles and fuel currently generate only along +Z (a "fixed direction"
bug — see `task.md`'s Context for the root cause read from source), and the world should instead
be exploratory in any direction, get progressively harder over time with new hazard types, and
gain a day/night visual cycle. Full 6-step briefs for every slice are in `task.md`.

**Blockers, updated 2026-08-19 (Slice 1 implementation session):** the `~/.claude/hooks/`/
`~/.claude/workflow.md` automation is still absent — done-checks run via plain `node --test` and
are hand-logged here, below. The Node blocker recorded earlier (v18.13.0, no `registerHooks`) was
**stale** — this machine's actual Node is v24.19.0, and every done-check (old and new) runs
directly with no error. See `task.md`'s header note for the full correction and a separate,
unrelated `npm`/`npx` breakage (malformed global `.npmrc`) that was routed around per-command.

- [x] **M8** — Omnidirectional exploration difficulty (foundation: `explorationDistance`,
      radial `chunkDifficulty`, `OBSTACLE_CHUNKS_LATERAL` parity) — **code + gate complete
      2026-08-19; human browser confirmation still outstanding (decisions.md DEC-6)**
- [ ] **M9** — Omnidirectional fuel field (replaces `FuelField`'s single +Z chain with a
      chunk-streamed field) — depends on M8 (done); next up
- [ ] **M10** — Progressive hazards: moving animals + splashing lakes — depends on M8 (done)
- [ ] **M11** — Day/night cycle + nocturnal animal density — depends on M10 (animals)

## 3D rewrite milestones (original arc, mostly delivered)

**Branch:** work is based on `v2/3-DimensionalGame`; M4/fuel was published on
`feature/obstacles-refuelling`, and the GAMEOVER slice moves to
`feature/game-ends-with-nofuelcondition`. Branch history is in `HANDOFF.md` / `scars.md` SCAR-5.

- [x] **M1** — Scaffold + static lit world + chase camera
      *(no bespoke done-check; built before the gate was live — see `scars.md` SCAR-3/SCAR-4.
      Covered indirectly by the build check and by M2+M3's assertions on `HeightSampler`.)*
- [x] **M2** — Terrain streaming (`TerrainManager`, 2D window: generate around, dispose out of range)
- [x] **M3** — Vehicle + suspension physics + keyboard input
- [x] **M4** — Obstacles (trees to steer around, logs to jump) + jump
- [ ] **M5** — Cockpit + orbit camera rigs, cycling on Shift+Tab **or `C`** (co-equal bindings)
- [ ] **M6** — HUD + START/PLAYING/GAMEOVER state machine + fuel + difficulty scaling
      *(fuel/difficulty plus fuel-empty/toppled GAMEOVER and Restart are complete and
      browser-confirmed; progressive terrain/fuel difficulty tuning is also complete;
      START and fell-off-world remain)*
- [ ] **M7** — Final polish + verified production build
- [x] **D1** — Correct the arcade→pygame doc drift (independent of M1–M7)
      *(was ticked prematurely at 14:00 while `QUICKSTART.md` was still wrong; completed
      14:32 and re-verified by `grep -rn -i arcade --include="*.md" .` rather than by
      re-reading the fix list — see `scars.md` SCAR-2 follow-up.)*

**Gate status as of 2026-08-03 23:42 IST:** progressive-difficulty gate PASS (**9/9**), prior
behavioral suites PASS (**48/48**), and build gate PASS (bundle **510,983 bytes**). User browser
check passed: "its great". Historical M2+M3 status: PASS (**16** behavioural tests,
exit 0); `.claude/checks/3d-build-check.sh` PASS (exit 0, bundle 491,801 bytes, `tsc --noEmit`
clean under `strict` + `noUncheckedIndexedAccess`). Both re-run on the current tree at that
time, not transcribed from an earlier run. The check script is now cwd-independent — verified by
running it from `/tmp` — so it can be invoked from anywhere.

**Browser checks have found 3 real bugs so far, none of which the gates caught** — all fixed:
- *round 1, 14:31* — terrain had a hard lateral boundary (streaming was Z-only), and
  left/right steering was mirrored. The steering bug had *passed* the done-check because the
  assertion encoded the buggy convention rather than the requirement.
- *round 2, 14:45* — the camera did not turn with the car (`ChaseCamera` used a world-axis
  offset), so the POV pointed one fixed direction regardless of heading. Now heading-relative,
  yaw-only to keep the horizon level.

Each fix added a regression test that was confirmed red first. **Browser check round 3 passed
clean** (user, 20:45) — M2+M3 confirmed playable, and M1–M3 committed. M4 is unblocked.

Keep the lesson though: two of three rounds found real bugs that 14–16 green assertions had
passed over. Gates verify invariants; only a human verifies that it plays right.

**Note on M1's browser check:** M1's own criteria (lit/shadowed/fogged hill, clean console,
resize) were never separately confirmed — the user's feedback at that point was that there was
no car and no input response, which was correct for M1's scope and prompted merging M2+M3.

## Done-Check Log
(populated by done-check runs — appended automatically by
`~/.claude/hooks/done-check-runner.js`, oldest first)

### feature-3d-vehicle-and-terrain-streaming — init — RED-BASELINE-OK (2026-08-03 14:03)
- **Test file**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
- **Branch**: `feature/3d-vehicle-and-terrain-streaming`
- **Output**:
  ```
  ✖ M2: TerrainManager keeps the live chunk count bounded while travelling (2.9641ms)
  ✖ M2: retired chunks actually release their GPU geometry, not just detach (2.178ms)
  ✖ M3: VehiclePhysics is constructible with no mesh or WebGL context (99.6348ms)
  ✖ M3: the vehicle settles on the surface — neither sinking through nor floating (1.0628ms)
  ✖ M3: throttle drives the vehicle forward along +Z, brake reverses it (2.7399ms)
  ✖ M3: steering changes lateral position while driving (0.8299ms)
  ✖ M3: simulation is deterministic under the fixed timestep (0.7643ms)
  ✖ M3: flip detection fires past the threshold and not when upright (0.8994ms)
  ✖ M3: gravity pulls an airborne vehicle back down to the surface (0.8353ms)
  ℹ tests 9
  ℹ suites 0
  ℹ pass 0
  ℹ fail 9
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 248.9037
  
  ✖ failing tests:
  
  test at tests\feature-3d-vehicle-and-terrain-streaming.donecheck.test.js:59:1
  ✖ M2: TerrainManager keeps the live chunk count bounded while travelling (2.9641ms)
    Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'three' imported from ~\Desktop\HillClimbRacerV1\tests\feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
        at Object.getPackageJSONURL (node:internal/modules/package_json_reader:301:9)
        at packageResolve (node:internal/modules/esm/resolve:768:81)
        at moduleResolve (node:internal/modules/esm/resolve:859:18)
        at defaultResolve (node:internal/modules/esm/resolve:992:11)
        at #cachedDefaultResolve (node:internal/modules/esm/loader:701:20)
        at #resolveAndMaybeBlockOnLoaderThread (node:internal/modules/esm/loader:721:38)
        at nextStep (node:internal/modules/customization_hooks:189:26)
        at resolve (~\Desktop\HillClimbRacerV1\tests\feature-3d-vehicle-and-terrain-streaming.donecheck.test.js:36:12)
        at nextStep (node:internal/modules/customization_hooks:189:26)
        at resolveWithHooks (node:internal/modules/customization_hooks:417:10) {
      code: 'ERR_MODULE_NOT_FOUND'
    }
  
  test at tests\feature-3d-vehicle-and-terrain-streaming.donecheck.test.js:94:1
  ✖ M2: retired chunks actually release their GPU geometry, not just detach (2.178ms)
    Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'three' imported from ~\Desktop\HillClimbRacerV1\tests\feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
        at Object.getPackageJSONURL (node:internal/modules/package_json_reader:301:9)
        at packageResolve (node:internal/modules/esm/resolve:768:81)
        at moduleResolve (node:internal/modules/esm/resolve:859:18)
        at defaultResolve (node:internal/modules/esm/resolve:992:11)
        at #cachedDefaultResolve (node:internal/modules/esm/loader:701:20)
        at #resolveAndMaybeBlockOnLoaderThread (node:internal/modules/esm/loader:721:38)
        at nextStep (node:internal/modules/customization_hooks:189:26)
        at resolve (~\Desktop\HillClimbRacerV1\tests\feature-3d-vehicle-and-terrain-streaming.donecheck.test.js:36:12)
        at nextStep (node:internal/modules/customization_hooks:189:26)
      
  ... [truncated 9069 chars]
  ```

### feature-3d-vehicle-and-terrain-streaming — verify — PASS (2026-08-03 14:09)
- **Test file**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
- **Branch**: `feature/3d-vehicle-and-terrain-streaming`
- **Output**:
  ```
  ✔ M2: TerrainManager keeps the live chunk count bounded while travelling (364.4523ms)
  ✔ M2: retired chunks actually release their GPU geometry, not just detach (195.1418ms)
  ✔ M3: VehiclePhysics is constructible with no mesh or WebGL context (5.0669ms)
  ✔ M3: the vehicle settles on the surface — neither sinking through nor floating (6.5466ms)
  ✔ M3: throttle drives the vehicle forward along +Z, brake reverses it (6.403ms)
  ✔ M3: steering changes lateral position while driving (1.8251ms)
  ✔ M3: simulation is deterministic under the fixed timestep (2.7905ms)
  ✔ M3: flip detection fires past the threshold and not when upright (0.3694ms)
  ✔ M3: gravity pulls an airborne vehicle back down to the surface (1.9387ms)
  ℹ tests 9
  ℹ suites 0
  ℹ pass 9
  ℹ fail 0
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 697.4572
  ```

### feature-3d-vehicle-and-terrain-streaming — verify — PASS (2026-08-03 14:19)
- **Test file**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
- **Branch**: `feature/3d-vehicle-and-terrain-streaming`
- **Output**:
  ```
  ✔ M2: TerrainManager keeps the live chunk count bounded while travelling (298.113ms)
  ✔ M2: retired chunks actually release their GPU geometry, not just detach (154.4514ms)
  ✔ M3: VehiclePhysics is constructible with no mesh or WebGL context (3.9391ms)
  ✔ M3: the vehicle settles on the surface — neither sinking through nor floating (5.2078ms)
  ✔ M3: throttle drives the vehicle forward along +Z, brake reverses it (4.4632ms)
  ✔ M3: steering changes lateral position, in the correct direction (3.5395ms)
  ✔ M3: steering authority scales with speed (grip model) (1.6644ms)
  ✔ M3: simulation is deterministic under the fixed timestep (3.6793ms)
  ✔ M3: flip detection fires past the threshold and not when upright (0.4214ms)
  ✔ M3: gravity pulls an airborne vehicle back down to the surface (1.6415ms)
  ℹ tests 10
  ℹ suites 0
  ℹ pass 10
  ℹ fail 0
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 569.4284
  ```

### feature-3d-vehicle-and-terrain-streaming — verify — PASS (2026-08-03 14:28)
- **Test file**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
- **Branch**: `feature/3d-vehicle-and-terrain-streaming`
- **Output**:
  ```
  ✔ M2: TerrainManager keeps the live chunk count bounded while travelling (599.4666ms)
  ✔ M2: retired chunks actually release their GPU geometry, not just detach (439.6688ms)
  ✔ M2: the world is continuous in every direction, not a Z-only corridor (676.6731ms)
  ✔ M3: VehiclePhysics is constructible with no mesh or WebGL context (4.827ms)
  ✔ M3: the vehicle settles on the surface — neither sinking through nor floating (4.5356ms)
  ✔ M3: throttle drives the vehicle forward along +Z, brake reverses it (4.6259ms)
  ✔ M3: steering goes the way the player pressed (not mirrored) (3.9405ms)
  ✔ M3: steering authority scales with speed (grip model) (1.7904ms)
  ✔ M3: simulation is deterministic under the fixed timestep (4.15ms)
  ✔ M3: flip detection fires past the threshold and not when upright (0.5231ms)
  ✔ M3: gravity pulls an airborne vehicle back down to the surface (1.7804ms)
  ℹ tests 11
  ℹ suites 0
  ℹ pass 11
  ℹ fail 0
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 1837.7408
  ```

### feature-3d-vehicle-and-terrain-streaming — verify — PASS (2026-08-03 14:30)
- **Test file**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
- **Branch**: `feature/3d-vehicle-and-terrain-streaming`
- **Output**:
  ```
  ✔ M2: TerrainManager keeps the live chunk count bounded while travelling (932.4101ms)
  ✔ M2: retired chunks actually release their GPU geometry, not just detach (642.0203ms)
  ✔ M2: the world is continuous in every direction, not a Z-only corridor (1043.7927ms)
  ✔ M3: VehiclePhysics is constructible with no mesh or WebGL context (4.2128ms)
  ✔ M3: the vehicle settles on the surface — neither sinking through nor floating (4.6662ms)
  ✔ M3: throttle drives the vehicle forward along +Z, brake reverses it (5.3922ms)
  ✔ M3: steering goes the way the player pressed (not mirrored) (3.7335ms)
  ✔ M3: steering authority scales with speed (grip model) (1.8568ms)
  ✔ M3: simulation is deterministic under the fixed timestep (4.6866ms)
  ✔ M3: flip detection fires past the threshold and not when upright (0.4822ms)
  ✔ M3: gravity pulls an airborne vehicle back down to the surface (2.2126ms)
  ℹ tests 11
  ℹ suites 0
  ℹ pass 11
  ℹ fail 0
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 2739.8386
  ```

### feature-3d-vehicle-and-terrain-streaming — verify — PASS (2026-08-03 14:44)
- **Test file**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
- **Branch**: `feature/3d-vehicle-and-terrain-streaming`
- **Output**:
  ```
  ✔ M2: TerrainManager keeps the live chunk count bounded while travelling (913.5845ms)
  ✔ M2: retired chunks actually release their GPU geometry, not just detach (640.522ms)
  ✔ M2: the world is continuous in every direction, not a Z-only corridor (1078.5009ms)
  ✔ M3: the chase camera follows the car heading, not a fixed world direction (3.7359ms)
  ✔ M3: the chase camera keeps the horizon level despite chassis pitch and roll (0.5654ms)
  ✔ M3: VehiclePhysics is constructible with no mesh or WebGL context (5.1397ms)
  ✔ M3: the vehicle settles on the surface — neither sinking through nor floating (4.5382ms)
  ✔ M3: throttle drives the vehicle forward along +Z, brake reverses it (4.2068ms)
  ✔ M3: steering goes the way the player pressed (not mirrored) (3.4229ms)
  ✔ M3: steering authority scales with speed (grip model) (2.12ms)
  ✔ M3: simulation is deterministic under the fixed timestep (3.3945ms)
  ✔ M3: flip detection fires past the threshold and not when upright (0.6182ms)
  ✔ M3: gravity pulls an airborne vehicle back down to the surface (2.7489ms)
  ℹ tests 13
  ℹ suites 0
  ℹ pass 13
  ℹ fail 0
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 2751.8157
  ```

### feature-3d-vehicle-and-terrain-streaming — verify — PASS (2026-08-03 14:45)
- **Test file**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
- **Branch**: `feature/3d-vehicle-and-terrain-streaming`
- **Output**:
  ```
  ✔ M2: TerrainManager keeps the live chunk count bounded while travelling (946.281ms)
  ✔ M2: retired chunks actually release their GPU geometry, not just detach (656.7218ms)
  ✔ M2: the world is continuous in every direction, not a Z-only corridor (1043.07ms)
  ✔ M3: the chase camera follows the car heading, not a fixed world direction (4.0226ms)
  ✔ M3: the chase camera keeps the horizon level despite chassis pitch and roll (0.4543ms)
  ✔ M3: VehiclePhysics is constructible with no mesh or WebGL context (3.6345ms)
  ✔ M3: the vehicle settles on the surface — neither sinking through nor floating (5.871ms)
  ✔ M3: throttle drives the vehicle forward along +Z, brake reverses it (4.9407ms)
  ✔ M3: steering goes the way the player pressed (not mirrored) (3.3647ms)
  ✔ M3: steering authority scales with speed (grip model) (1.3236ms)
  ✔ M3: simulation is deterministic under the fixed timestep (3.3063ms)
  ✔ M3: flip detection fires past the threshold and not when upright (0.4967ms)
  ✔ M3: gravity pulls an airborne vehicle back down to the surface (1.8415ms)
  ℹ tests 13
  ℹ suites 0
  ℹ pass 13
  ℹ fail 0
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 2766.475
  ```

### feature-3d-vehicle-and-terrain-streaming — verify — PASS (2026-08-03 14:51)
- **Test file**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
- **Branch**: `feature/3d-vehicle-and-terrain-streaming`
- **Output**:
  ```
  ✔ M2: TerrainManager keeps the live chunk count bounded while travelling (962.2855ms)
  ✔ M2: retired chunks actually release their GPU geometry, not just detach (735.7988ms)
  ✔ M2: the world is continuous in every direction, not a Z-only corridor (1067.4267ms)
  ✔ M3: the chase camera follows the car heading, not a fixed world direction (4.1196ms)
  ✔ M3: the chase camera keeps the horizon level despite chassis pitch and roll (0.5251ms)
  ✔ M3: VehiclePhysics is constructible with no mesh or WebGL context (4.1721ms)
  ✔ M3: the vehicle settles on the surface — neither sinking through nor floating (4.6246ms)
  ✔ M3: throttle drives the vehicle forward along +Z, brake reverses it (5.9266ms)
  ✔ M3: steering goes the way the player pressed (not mirrored) (3.5326ms)
  ✔ M3: steering authority scales with speed (grip model) (1.7228ms)
  ✔ M3: simulation is deterministic under the fixed timestep (3.1994ms)
  ✔ M3: flip detection fires past the threshold and not when upright (0.375ms)
  ✔ M3: gravity pulls an airborne vehicle back down to the surface (1.8307ms)
  ℹ tests 13
  ℹ suites 0
  ℹ pass 13
  ℹ fail 0
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 2890.5632
  ```

### feature-3d-vehicle-and-terrain-streaming — verify — PASS (2026-08-03 14:56)
- **Test file**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
- **Branch**: `feature/3d-vehicle-and-terrain-streaming`
- **Output**:
  ```
  ✔ M2: TerrainManager keeps the live chunk count bounded while travelling (921.5383ms)
  ✔ M2: retired chunks actually release their GPU geometry, not just detach (677.7867ms)
  ✔ M2: the world is continuous in every direction, not a Z-only corridor (1045.2665ms)
  ✔ M3: the chase camera follows the car heading, not a fixed world direction (4.6223ms)
  ✔ M3: the chase camera keeps the horizon level despite chassis pitch and roll (0.6464ms)
  ✔ M3: VehiclePhysics is constructible with no mesh or WebGL context (4.757ms)
  ✔ M3: the vehicle settles on the surface — neither sinking through nor floating (5.3882ms)
  ✔ M3: throttle drives the vehicle forward along +Z, brake reverses it (4.6233ms)
  ✔ M3: steering goes the way the player pressed (not mirrored) (3.7017ms)
  ✔ M3: steering authority scales with speed (grip model) (1.738ms)
  ✔ M3: simulation is deterministic under the fixed timestep (3.1428ms)
  ✔ M3: flip detection fires past the threshold and not when upright (0.4688ms)
  ✔ M3: sustained over-rotation sets flipped; a brief one does not (4.844ms)
  ✔ M3: gravity pulls an airborne vehicle back down to the surface (1.8699ms)
  ℹ tests 14
  ℹ suites 0
  ℹ pass 14
  ℹ fail 0
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 2782.4556
  ```

### feature-3d-vehicle-and-terrain-streaming — verify — PASS (2026-08-03 20:37)
- **Test file**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
- **Branch**: `feature/3d-vehicle-and-terrain-streaming`
- **Output**:
  ```
  ✔ MathUtils: smoothingFactor handles a non-positive half-life by snapping (44.3155ms)
  ✔ MathUtils: smoothstep handles a zero-width edge range (0.5058ms)
  ✔ M2: TerrainManager keeps the live chunk count bounded while travelling (1009.9987ms)
  ✔ M2: retired chunks actually release their GPU geometry, not just detach (641.9889ms)
  ✔ M2: the world is continuous in every direction, not a Z-only corridor (1058.7433ms)
  ✔ M3: the chase camera follows the car heading, not a fixed world direction (4.4256ms)
  ✔ M3: the chase camera keeps the horizon level despite chassis pitch and roll (0.5629ms)
  ✔ M3: VehiclePhysics is constructible with no mesh or WebGL context (4.0715ms)
  ✔ M3: the vehicle settles on the surface — neither sinking through nor floating (4.9688ms)
  ✔ M3: throttle drives the vehicle forward along +Z, brake reverses it (5.0411ms)
  ✔ M3: steering goes the way the player pressed (not mirrored) (3.5505ms)
  ✔ M3: steering authority scales with speed (grip model) (1.7386ms)
  ✔ M3: simulation is deterministic under the fixed timestep (3.0311ms)
  ✔ M3: flip detection fires past the threshold and not when upright (0.3308ms)
  ✔ M3: sustained over-rotation sets flipped; a brief one does not (4.2808ms)
  ✔ M3: gravity pulls an airborne vehicle back down to the surface (2.0152ms)
  ℹ tests 16
  ℹ suites 0
  ℹ pass 16
  ℹ fail 0
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 2909.4499
  ```

### feature-3d-vehicle-and-terrain-streaming — verify — PASS (2026-08-03 20:46)
- **Test file**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
- **Branch**: `feature/3d-vehicle-and-terrain-streaming`
- **Output**:
  ```
  ✔ MathUtils: smoothingFactor handles a non-positive half-life by snapping (51.3631ms)
  ✔ MathUtils: smoothstep handles a zero-width edge range (0.4194ms)
  ✔ M2: TerrainManager keeps the live chunk count bounded while travelling (900.34ms)
  ✔ M2: retired chunks actually release their GPU geometry, not just detach (623.916ms)
  ✔ M2: the world is continuous in every direction, not a Z-only corridor (990.6808ms)
  ✔ M3: the chase camera follows the car heading, not a fixed world direction (3.2608ms)
  ✔ M3: the chase camera keeps the horizon level despite chassis pitch and roll (0.4364ms)
  ✔ M3: VehiclePhysics is constructible with no mesh or WebGL context (3.5877ms)
  ✔ M3: the vehicle settles on the surface — neither sinking through nor floating (4.1956ms)
  ✔ M3: throttle drives the vehicle forward along +Z, brake reverses it (4.1991ms)
  ✔ M3: steering goes the way the player pressed (not mirrored) (3.2319ms)
  ✔ M3: steering authority scales with speed (grip model) (1.2685ms)
  ✔ M3: simulation is deterministic under the fixed timestep (2.7711ms)
  ✔ M3: flip detection fires past the threshold and not when upright (0.2845ms)
  ✔ M3: sustained over-rotation sets flipped; a brief one does not (3.8853ms)
  ✔ M3: gravity pulls an airborne vehicle back down to the surface (1.6729ms)
  ℹ tests 16
  ℹ suites 0
  ℹ pass 16
  ℹ fail 0
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 2698.6701
  ```

### feature-obstacles-fuel-and-difficulty-ramp — init — MISSING (2026-08-03 20:58)
- **Test file**: tests/feature-obstacles-fuel-and-difficulty-ramp.donecheck.test.js
- **Branch**: `feature/obstacles-fuel-and-difficulty-ramp`
- **Output**:
  ```
  No done-check file created yet.
  ```

### feature-obstacles-fuel-and-difficulty-ramp — init — RED-BASELINE-OK (2026-08-03 21:05)
- **Test file**: tests/feature-obstacles-fuel-and-difficulty-ramp.donecheck.test.js
- **Branch**: `feature/obstacles-fuel-and-difficulty-ramp`
- **Output**:
  ```
  ✖ difficulty: rises with distance, from 1.0, and is a pure function (6.8534ms)
  ✖ fuel model: burns only under throttle or brake, ported from vehicle.py (1.8912ms)
  ✖ fuel model: grade weighting matches the 2D cost integral (1.5011ms)
  ✖ fuel system: drains under throttle, holds when parked, clamps at both ends (2.1231ms)
  ✖ fuel system: burn is frame-rate independent (1.7079ms)
  ✖ fuel system: an empty tank cuts the engine but leaves steering and brakes (1.5599ms)
  ✖ fuel planner: places the canister past the empty point but inside flat-out reach (3.2612ms)
  ✖ fuel planner: both bounds hold at every difficulty and start point (1.6515ms)
  ✖ fuel planner: difficulty tightens the margin, it never loosens it (1.9734ms)
  ✖ fuel planner: grade weighting shortens legs before a climb (1.768ms)
  ✖ fuel planner: deterministic, and chains forward without stalling (1.5064ms)
  ✖ fuel planner: honours a blocked-position predicate so canisters never sit inside trees (1.8217ms)
  ✖ obstacles: spawning is deterministic per chunk (1.2292ms)
  ✖ obstacles: density rises with difficulty and stays capped (1.3381ms)
  ✖ obstacles: sit on the sampled terrain, inside their own chunk (1.4946ms)
  ✖ obstacles: both kinds appear, and branches genuinely need a jump (2.2338ms)
  ✖ obstacles: always leave a drivable gap across the corridor (1.8212ms)
  ✖ collision: trees block regardless of height, branches only until you clear them (1.373ms)
  ✖ vehicle: Space jumps only from the ground, and clears a branch (269.5075ms)
  ✖ vehicle: a tree stops it dead, a branch scrubs speed, neither is passed through (39.8129ms)
  ℹ tests 20
  ℹ suites 0
  ℹ pass 0
  ℹ fail 20
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 641.3203
  
  ✖ failing tests:
  
  test at tests\feature-obstacles-fuel-and-difficulty-ramp.donecheck.test.js:94:1
  ✖ difficulty: rises with distance, from 1.0, and is a pure function (6.8534ms)
    Error [ERR_MODULE_NOT_FOUND]: Cannot find module '~\Desktop\HillClimbRacerV1\hill_climb_racer_3d\src\core\difficulty.ts' imported from ~\Desktop\HillClimbRacerV1\hill_climb_racer_3d\src\core\constants.ts
        at finalizeResolution (node:internal/modules/esm/resolve:271:11)
        at moduleResolve (node:internal/modules/esm/resolve:865:10)
        at defaultResolve (node:internal/modules/esm/resolve:992:11)
        at #cachedDefaultResolve (node:internal/modules/esm/loader:701:20)
        at #resolveAndMaybeBlockOnLoaderThread (node:internal/modules/esm/loader:721:38)
        at nextStep (node:internal/modules/customization_hooks:189:26)
        at resolve (~\Desktop\HillClimbRacerV1\tests\feature-obstacles-fuel-and-difficulty-ramp.donecheck.test.js:60:14)
        at nextStep (node:internal/modules/customization_hooks:189:26)
        at resolveWithHooks (node:internal/modules/customization_hooks:417:10)
        at ModuleLoader.resolveSync (node:internal/modules/esm/loader:747:16) {
      code: 'ERR_MODULE_NOT_FOUND',
      url: 'file:///C:~/Desktop/HillClimbRacerV1/hill_climb_racer_3d/src/core/difficulty.ts'
    }
  
  test at tests\feature-ob
  ... [truncated 23070 chars]
  ```

### feature-obstacles-fuel-and-difficulty-ramp — verify — PASS (2026-08-03 21:29)
- **Test file**: tests/feature-obstacles-fuel-and-difficulty-ramp.donecheck.test.js
- **Branch**: `feature/obstacles-fuel-and-difficulty-ramp`
- **Output**:
  ```
  ✔ difficulty: rises with distance, from 1.0, and is a pure function (110.8695ms)
  ✔ fuel model: burns only under throttle or brake, ported from vehicle.py (11.4266ms)
  ✔ fuel model: grade weighting matches the 2D cost integral (1.1506ms)
  ✔ fuel system: drains under throttle, holds when parked, clamps at both ends (12.154ms)
  ✔ fuel system: burn is frame-rate independent (2.0389ms)
  ✔ fuel system: an empty tank cuts the engine but leaves steering and brakes (1.225ms)
  ✔ fuel planner: places the canister past the empty point but inside flat-out reach (12.2253ms)
  ✔ fuel planner: both bounds hold at every difficulty and start point (158.5389ms)
  ✔ fuel planner: difficulty tightens the margin, it never loosens it (1.8173ms)
  ✔ fuel planner: grade weighting shortens legs before a climb (2.2882ms)
  ✔ fuel planner: deterministic, and chains forward without stalling (23.1539ms)
  ✔ fuel planner: honours a blocked-position predicate so canisters never sit inside trees (1.7086ms)
  ✔ obstacles: spawning is deterministic per chunk (22.9695ms)
  ✔ obstacles: density rises with difficulty and stays capped (11.3979ms)
  ✔ obstacles: sit on the sampled terrain, inside their own chunk (3.6918ms)
  ✔ obstacles: both kinds appear, and branches genuinely need a jump (6.0061ms)
  ✔ obstacles: always leave a drivable gap across the corridor (27.4983ms)
  ✔ collision: trees block regardless of height, branches only until you clear them (2.0059ms)
  ✔ vehicle: Space jumps only from the ground, and clears a branch (41.0688ms)
  ✔ vehicle: a tree stops it dead, a branch scrubs speed, neither is passed through (54.0834ms)
  ℹ tests 20
  ℹ suites 0
  ℹ pass 20
  ℹ fail 0
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 770.6794
  ```

### feature-obstacles-fuel-and-difficulty-ramp — verify — PASS (2026-08-03 21:38)
- **Test file**: tests/feature-obstacles-fuel-and-difficulty-ramp.donecheck.test.js
- **Branch**: `feature/obstacles-fuel-and-difficulty-ramp`
- **Output**:
  ```
  ✔ difficulty: rises with distance, from 1.0, and is a pure function (112.1234ms)
  ✔ fuel model: burns only under throttle or brake, ported from vehicle.py (13.6821ms)
  ✔ fuel model: grade weighting matches the 2D cost integral (1.2087ms)
  ✔ fuel system: drains under throttle, holds when parked, clamps at both ends (13.2865ms)
  ✔ fuel system: burn is frame-rate independent (1.9406ms)
  ✔ fuel system: an empty tank cuts the engine but leaves steering and brakes (1.386ms)
  ✔ fuel planner: places the canister past the empty point but inside flat-out reach (15.0121ms)
  ✔ fuel planner: both bounds hold at every difficulty and start point (157.3794ms)
  ✔ fuel planner: difficulty tightens the margin, it never loosens it (1.6415ms)
  ✔ fuel planner: grade weighting shortens legs before a climb (2.8713ms)
  ✔ fuel planner: deterministic, and chains forward without stalling (25.0907ms)
  ✔ fuel planner: honours a blocked-position predicate so canisters never sit inside trees (1.6548ms)
  ✔ obstacles: spawning is deterministic per chunk (19.8784ms)
  ✔ obstacles: density rises with difficulty and stays capped (11.825ms)
  ✔ obstacles: sit on the sampled terrain, inside their own chunk (3.2413ms)
  ✔ obstacles: both kinds appear, and branches genuinely need a jump (4.4314ms)
  ✔ obstacles: always leave a drivable gap across the corridor (29.0741ms)
  ✔ collision: trees block regardless of height, branches only until you clear them (1.9438ms)
  ✔ vehicle: Space jumps only from the ground, and clears a branch (40.2646ms)
  ✔ vehicle: a tree stops it dead, a branch scrubs speed, neither is passed through (57.8998ms)
  ℹ tests 20
  ℹ suites 0
  ℹ pass 20
  ℹ fail 0
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 802.227
  ```

### feature-fuel-empty-and-rollover-game-over — init — RED-BASELINE-OK (2026-08-03 22:09)
- **Test file**: tests/feature-fuel-empty-and-rollover-game-over.donecheck.test.js
- **Branch**: `feature/fuel-empty-and-rollover-game-over`
- **Output**:
  ```
  ✖ fuel depletion ends the active run with the out-of-fuel reason (1.9157ms)
  ✖ a sustained topple ends the active run with the toppled reason (0.7202ms)
  ✖ game over is latched until restart, then clears completely (1.5771ms)
  ✖ the rollover boundary is challenging but recoverable: 79° safe, 81° toppled (101.4717ms)
  ✖ rollover requires 0.8 continuous seconds, not a one-frame tilt (0.7583ms)
  ✖ restart restores a full fuel tank (6.0866ms)
  ✖ the visible Restart button invokes the restart callback (3.262ms)
  ℹ tests 7
  ℹ suites 0
  ℹ pass 0
  ℹ fail 7
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 237.1624

  ✖ failing tests:

  test at tests\feature-fuel-empty-and-rollover-game-over.donecheck.test.js:42:1
  ✖ fuel depletion ends the active run with the out-of-fuel reason (1.9157ms)
    Error [ERR_MODULE_NOT_FOUND]: Cannot find module '~\Desktop\HillClimbRacerV1\hill_climb_racer_3d\src\core\GameState.ts' imported from ~\Desktop\HillClimbRacerV1\hill_climb_racer_3d\src\core\constants.ts
        at finalizeResolution (node:internal/modules/esm/resolve:271:11)
        at moduleResolve (node:internal/modules/esm/resolve:865:10)
        at defaultResolve (node:internal/modules/esm/resolve:992:11)
        at #cachedDefaultResolve (node:internal/modules/esm/loader:701:20)
        at #resolveAndMaybeBlockOnLoaderThread (node:internal/modules/esm/loader:721:38)
        at nextStep (node:internal/modules/customization_hooks:189:26)
        at resolve (~\Desktop\HillClimbRacerV1\tests\feature-fuel-empty-and-rollover-game-over.donecheck.test.js:34:14)
        at nextStep (node:internal/modules/customization_hooks:189:26)
        at resolveWithHooks (node:internal/modules/customization_hooks:417:10)
        at ModuleLoader.resolveSync (node:internal/modules/esm/loader:747:16) {
      code: 'ERR_MODULE_NOT_FOUND',
      url: 'file:///C:~/Desktop/HillClimbRacerV1/hill_climb_racer_3d/src/core/GameState.ts'
    }

  test at tests\feature-fuel-empty-and-rollover-game-over.donecheck.test.js:52:1
  ✖ a sustained topple ends the active run with the toppled reason (0.7202ms)
    Error [ERR_MODULE_NOT_FOUND]: Cannot find module '~\Desktop\HillClimbRacerV1\hill_climb_racer_3d\src\core\GameState.ts' imported from ~\Desktop\HillClimbRacerV1\hill_climb_racer_3d\src\core\constants.ts
        at finalizeResolution (node:internal/modules/esm/resolve:271:11)
        at moduleResolve (node:internal/modules/esm/resolve:865:10)
        at defaultResolve (node:internal/modules/esm/resolve:992:11)
        at #cachedDefaultResolve (node:internal/modules/esm/loader:701:20)
        at #resolveAndMaybeBlockOnLoaderThread (node:internal/modules/esm/loader:721:38)
        at nextStep (node:internal/modules/customization_hooks:189:26)
        at resolve (~\Desktop\HillClimbRacerV1\tests\feature-fuel-empty-and-rollover-game-over.donecheck.test.js:34:14)
        at nextStep (node:internal/modules/customization_hooks:189:26)
        at resolveWithHooks (node:internal/modules/customization_hooks:417:10)
        at ModuleLoader.resolveSync (node:internal/modules/
  ... [truncated 3744 chars]
  ```

### feature-fuel-empty-and-rollover-game-over — verify — PASS (2026-08-03 22:18)
- **Test file**: tests/feature-fuel-empty-and-rollover-game-over.donecheck.test.js
- **Branch**: `feature/fuel-empty-and-rollover-game-over`
- **Output**:
  ```
  ✔ fuel depletion ends the active run with the out-of-fuel reason (46.1934ms)
  ✔ a sustained topple ends the active run with the toppled reason (0.4075ms)
  ✔ game over is latched until restart, then clears completely (0.4156ms)
  ✔ the rollover boundary is challenging but recoverable: 79° safe, 81° toppled (54.0686ms)
  ✔ rollover requires 0.8 continuous seconds, not a one-frame tilt (0.5975ms)
  ✔ restart restores a full fuel tank (3.9518ms)
  ✔ restart rebuilds the fuel-canister chain from the starting line (24.3401ms)
  ✔ the visible Restart button invokes the restart callback (3.8259ms)
  ℹ tests 8
  ℹ suites 0
  ℹ pass 8
  ℹ fail 0
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 258.0673
  ```

### feature-progressive-hills-and-fuel-pressure — init — RED-BASELINE-OK (2026-08-03 23:12)
- **Test file**: tests/feature-progressive-hills-and-fuel-pressure.donecheck.test.js
- **Branch**: `feature/progressive-hills-and-fuel-pressure`
- **Output**:
  ```
  ✔ the opening terrain remains the familiar, approachable baseline (157.7283ms)
  ✖ late descents are at least 35% steeper than opening descents (5.4345ms)
  ✔ terrain remains continuous across streamed chunk seams as difficulty rises (1.1172ms)
  ✖ required fuel pace starts at 16 m/s, rises monotonically, and caps at 22 m/s (2.3751ms)
  ✖ late fuel legs are at least 40% wider but remain inside flat-out reach (6.3306ms)
  ✔ wider late fuel legs stay reachable on the real deterministic terrain (2.4334ms)
  ℹ tests 6
  ℹ suites 0
  ℹ pass 3
  ℹ fail 3
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 297.2109

  ✖ failing tests:

  test at tests\feature-progressive-hills-and-fuel-pressure.donecheck.test.js:68:1
  ✖ late descents are at least 35% steeper than opening descents (5.4345ms)
    AssertionError [ERR_ASSERTION]: late downhill grade 0.0365 is not 35% above opening 0.0359; the hills do not become materially harder
        at TestContext.<anonymous> (~\Desktop\HillClimbRacerV1\tests\feature-progressive-hills-and-fuel-pressure.donecheck.test.js:75:10)
        at async Test.run (node:internal/test_runner/test:1332:7)
        at async Test.processPendingSubtests (node:internal/test_runner/test:911:7) {
      generatedMessage: false,
      code: 'ERR_ASSERTION',
      actual: false,
      expected: true,
      operator: '==',
      diff: 'simple'
    }

  test at tests\feature-progressive-hills-and-fuel-pressure.donecheck.test.js:95:1
  ✖ required fuel pace starts at 16 m/s, rises monotonically, and caps at 22 m/s (2.3751ms)
    TypeError: fuelRequiredPace is not a function
        at TestContext.<anonymous> (~\Desktop\HillClimbRacerV1\tests\feature-progressive-hills-and-fuel-pressure.donecheck.test.js:99:16)
        at async Test.run (node:internal/test_runner/test:1332:7)
        at async Test.processPendingSubtests (node:internal/test_runner/test:911:7)

  test at tests\feature-progressive-hills-and-fuel-pressure.donecheck.test.js:110:1
  ✖ late fuel legs are at least 40% wider but remain inside flat-out reach (6.3306ms)
    AssertionError [ERR_ASSERTION]: late leg 270.0m is not 40% wider than opening 208.0m
        at TestContext.<anonymous> (~\Desktop\HillClimbRacerV1\tests\feature-progressive-hills-and-fuel-pressure.donecheck.test.js:118:10)
        at async Test.run (node:internal/test_runner/test:1332:7)
        at async Test.processPendingSubtests (node:internal/test_runner/test:911:7) {
      generatedMessage: false,
      code: 'ERR_ASSERTION',
      actual: false,
      expected: true,
      operator: '==',
      diff: 'simple'
    }
  ```

### feature-progressive-hills-and-fuel-pressure — verify — PASS (2026-08-03 23:35)
- **Test file**: tests/feature-progressive-hills-and-fuel-pressure.donecheck.test.js
- **Branch**: `feature/progressive-hills-and-fuel-pressure`
- **Output**:
  ```
  ✔ the opening terrain remains the familiar, approachable baseline (93.5361ms)
  ✔ late descents are at least 35% steeper than opening descents (2.9789ms)
  ✔ terrain remains continuous across streamed chunk seams as difficulty rises (0.9753ms)
  ✔ slope gravity is natural, sign-correct, and bounded by gravity (8.7345ms)
  ✔ the real vehicle accelerates materially slower uphill than on flat ground (6.9905ms)
  ✔ required fuel pace starts at 16 m/s, rises monotonically, and caps at 22 m/s (0.8547ms)
  ✔ late fuel legs are at least 40% wider but remain inside flat-out reach (5.8046ms)
  ✔ wider late fuel legs stay reachable on the real deterministic terrain (4.3473ms)
  ℹ tests 8
  ℹ suites 0
  ℹ pass 8
  ℹ fail 0
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 225.4462
  ```

### feature-progressive-hills-and-fuel-pressure — verify — PASS (2026-08-03 23:44)
- **Test file**: tests/feature-progressive-hills-and-fuel-pressure.donecheck.test.js
- **Branch**: `feature/progressive-hills-and-fuel-pressure`
- **Output**:
  ```
  ✔ the opening terrain remains the familiar, approachable baseline (112.068ms)
  ✔ late descents are at least 35% steeper than opening descents (2.886ms)
  ✔ terrain remains continuous across streamed chunk seams as difficulty rises (1.0131ms)
  ✔ terrain challenge rises smoothly with distance and stays capped (0.5248ms)
  ✔ slope gravity is natural, sign-correct, and bounded by gravity (8.0584ms)
  ✔ the real vehicle accelerates materially slower uphill than on flat ground (6.3845ms)
  ✔ required fuel pace starts at 16 m/s, rises monotonically, and caps at 22 m/s (0.8061ms)
  ✔ late fuel legs are at least 40% wider but remain inside flat-out reach (5.0146ms)
  ✔ wider late fuel legs stay reachable on the real deterministic terrain (3.1938ms)
  ℹ tests 9
  ℹ suites 0
  ℹ pass 9
  ℹ fail 0
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 239.3049
  ```

---

**Below this point, hand-logged** (see `task.md` header note: no `~/.claude/hooks/` on this
machine, so nothing appends these automatically). Same format as the runner used.

### feature-omnidirectional-difficulty — init — RED-BASELINE-OK (2026-08-19 00:20 IST)
- **Test file**: tests/feature-omnidirectional-difficulty.donecheck.test.js
- **Branch**: `worktree-omnidirectional-exploration` (isolated worktree off
  `feature/game-ends-with-nofuelcondition`; see `git rev-parse --abbrev-ref HEAD`, not this line,
  before trusting a branch name — SCAR-5)
- **Output** (7/7 failing, all for real reasons — most on `explorationDistance` not existing yet,
  one on a genuine cross-check disagreement, not an import crash):
  ```
  ✖ explorationDistance: radial distance from the start line, in every direction
    TypeError: explorationDistance is not a function
  ✖ difficulty and terrain scale agree across every direction of travel, not only +Z
    TypeError: explorationDistance is not a function
  ✖ the opening safe zone is a disc around the start line, not a Z-only band
    TypeError: explorationDistance is not a function
  ✖ chunkDifficulty(ix, iz) is read identically by direct spawning and by footprintBlocked, off-axis
    AssertionError: footprintBlocked must recognise the obstacle it placed itself at (4180.5, 84.9)
  ✖ OBSTACLE_CHUNKS_LATERAL matches terrain CHUNKS_LATERAL — obstacles stream as far sideways as the ground
    AssertionError: obstacles must populate exactly as far sideways as the terrain streams — 1 !== 2
  ✖ ObstacleField actually streams the widened lateral window
    AssertionError: obstacle chunk count must match the terrain-sized window, not the narrower old one — 15 !== 25
  ✖ a straight +Z drive collapses to the old Z-only law exactly (VEHICLE_START_X is 0)
    TypeError: explorationDistance is not a function
  ℹ tests 7
  ℹ pass 0
  ℹ fail 7
  ```

### feature-omnidirectional-difficulty — verify — PASS (2026-08-19 00:34 IST)
- **Test file**: tests/feature-omnidirectional-difficulty.donecheck.test.js
- **Branch**: `worktree-omnidirectional-exploration`
- **Output**:
  ```
  ✔ explorationDistance: radial distance from the start line, in every direction (57.0207ms)
  ✔ difficulty and terrain scale agree across every direction of travel, not only +Z (0.5539ms)
  ✔ the opening safe zone is a disc around the start line, not a Z-only band (0.384ms)
  ✔ chunkDifficulty(ix, iz) is read identically by direct spawning and by footprintBlocked, off-axis (40.067ms)
  ✔ OBSTACLE_CHUNKS_LATERAL matches terrain CHUNKS_LATERAL — obstacles stream as far sideways as the ground (0.326ms)
  ✔ ObstacleField actually streams the widened lateral window (9.0008ms)
  ✔ a straight +Z drive collapses to the old Z-only law exactly (VEHICLE_START_X is 0) (0.3439ms)
  ℹ tests 7
  ℹ pass 7
  ℹ fail 0
  ℹ duration_ms 186.6622
  ```

### Full regression — node --test tests/*.donecheck.test.js — PASS (2026-08-19 00:36 IST)
- **Includes**: all 4 pre-existing suites (57 tests) + the new Slice 1 gate (7 tests), after fixing
  three stale `chunkDifficulty(iz)` call sites in
  `feature-obstacles-fuel-and-difficulty-ramp.donecheck.test.js` (no-slop pass finding — see
  `task.md`'s Slice 1 status).
  ```
  ℹ tests 64
  ℹ suites 0
  ℹ pass 64
  ℹ fail 0
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 3116.2908
  ```

### Build gate — tsc --noEmit + vite build — PASS (2026-08-19 00:37 IST)
- `node node_modules/typescript/bin/tsc --noEmit` (routed around broken `npx`, see `task.md`
  header note): no output, exit 0.
- `node node_modules/vite/bin/vite.js build`: succeeded, `dist/index.html` +
  `dist/assets/index-xzDNtIqI.js` **511,200 bytes** (was 510,983 bytes before this slice).
