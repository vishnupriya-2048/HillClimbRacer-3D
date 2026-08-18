# Log

Entries carry date AND time (YYYY-MM-DD HH:MM TZ), not just a date, for proper
same-day ordering.

**Ordering convention: newest first, everywhere.** Date sections descend, and entries
within a date section descend by time. Matches `decisions.md` and `scars.md`, so the whole
second-brain reads the same way.

> **Note on format:** from 2026-08-03 the PostToolUse hooks in `~/.claude/settings.json`
> also append machine-generated `### HH:MM - Create/Edit` and `### HH:MM - Done-Check: …`
> entries. Those are tool output, kept as an audit trail; the hand-written narrative
> entries marked `— <summary>` are what a human should read.
>
> The hook inserts at the top of its date section, which usually preserves descending
> order but interleaves whenever a hand-written entry is added afterwards — so this file
> needs an occasional manual re-sort. If you find entries out of order, that is why; fix
> them rather than assuming the timestamps are wrong.

## 2026-08-19

### 00:37 IST - feature-omnidirectional-difficulty (M8, Slice 1) — code + gate complete
- **Task**: `# Feature: Omnidirectional exploration difficulty` (branch
  `worktree-omnidirectional-exploration`, isolated off `feature/game-ends-with-nofuelcondition`;
  no `PostToolUse` hooks exist on this machine to derive/enforce a branch name — see `task.md`
  header note — so this is hand-written, not hook-generated).
- Added `explorationDistance(x, z)` to `core/difficulty.ts` as the single radial source of truth
  for "how far has the player explored", replacing three independent Z-only reads that were the
  actual cause of "obstacles and refuelling only work in one direction". Re-pointed
  `HeightSampler.getHeight`, `Game.frame`'s HUD payload, and `FuelField.planAhead` at it;
  `chunkDifficulty` now takes both chunk indices instead of Z alone; `OBSTACLE_CHUNKS_LATERAL`
  raised 1 → 2 to match terrain's window; `Game.furthestZ` replaced with a monotonic radial
  `furthestExplorationDistance`.
- Done-check `tests/feature-omnidirectional-difficulty.donecheck.test.js`: red baseline 7/7 failing
  (2026-08-19 00:20 IST, one a genuine cross-check disagreement rather than an import crash — see
  `TASKS.md` Done-Check Log), green 7/7 after implementation (00:34 IST). Full regression
  `node --test tests/*.donecheck.test.js`: **64/64 PASS**. Build gate (`tsc --noEmit` + `vite
  build`, run directly rather than via `npx` — see below): **PASS**, bundle 511,200 bytes.
- No-slop pass found and fixed one real issue: three call sites in the pre-existing
  `feature-obstacles-fuel-and-difficulty-ramp.donecheck.test.js` used the old 1-arg
  `chunkDifficulty(iz)` form, which the new signature silently misread as `chunkDifficulty(indexX
  = iz, indexZ = undefined)` — floors to a constant difficulty of 1 via `NaN > 0` being false. The
  suite stayed green throughout only because a constant-difficulty obstacle set happens to be a
  prefix subset of the correct one; fixed to pass both indices explicitly.
- Two environment corrections made while starting this slice, both flagged in `task.md`'s header
  note and `TASKS.md`'s blockers: (1) the machine's Node is v24.19.0, not the v18.13.0 an earlier
  planning pass recorded — every done-check runs fine; (2) `npm`/`npx` are broken by a malformed
  global `.npmrc` (`script-shell=C:\Program Files\Git\bin\bash.exe`, unquoted), worked around by
  invoking `node node_modules/typescript/bin/tsc` and `node node_modules/vite/bin/vite.js build`
  directly, and by copying `node_modules/` from the already-installed sibling checkout instead of
  reinstalling.
- **Outstanding:** human browser confirmation (decisions.md DEC-6) — this session had no browser.
  Next: reverse off the start line, or drive hard left/right for a couple of minutes each, and
  confirm the world visibly gets harder at the same rate driving forward already does. Slice 2
  (M9, omnidirectional fuel field) is next in the backlog once that lands.

## 2026-08-03

### 23:44 - Done-Check: verify feature-progressive-hills-and-fuel-pressure — PASS
- **Task**: feature-progressive-hills-and-fuel-pressure (branch `feature/progressive-hills-and-fuel-pressure`)
- **Mode**: verify
- **Status**: PASS
- **File**: tests/feature-progressive-hills-and-fuel-pressure.donecheck.test.js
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

### 23:42 IST — Progressive difficulty browser-confirmed

- Preserved the opening 600m, then ramped terrain height/grade smoothly to 1.6x at 4.4km.
- Raised required fuel pace from 16 to 22m/s and widened hardest flat legs to 303.75m while
  retaining a 10% flat-out reserve.
- Replaced approximate slope resistance with bounded physical gravity projection.
- Verified new gate 9/9, regressions 48/48, production build 510,983 bytes, and user playtest.

### 23:35 - Done-Check: verify feature-progressive-hills-and-fuel-pressure — PASS
- **Task**: feature-progressive-hills-and-fuel-pressure (branch `feature/progressive-hills-and-fuel-pressure`)
- **Mode**: verify
- **Status**: PASS
- **File**: tests/feature-progressive-hills-and-fuel-pressure.donecheck.test.js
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

### 23:12 - Done-Check: init feature-progressive-hills-and-fuel-pressure — RED-BASELINE-OK
- **Task**: feature-progressive-hills-and-fuel-pressure (branch `feature/progressive-hills-and-fuel-pressure`)
- **Mode**: init
- **Status**: RED-BASELINE-OK
- **File**: tests/feature-progressive-hills-and-fuel-pressure.donecheck.test.js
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

### 22:22 IST — Fuel/topple GAMEOVER and Restart browser-confirmed

- Added a latched PLAYING/GAMEOVER state driven by the existing fuel-empty and flipped facts.
- Tuned rollover to 80 degrees from world-up for 0.8 continuous seconds.
- Added a reason-specific GAME OVER overlay, final distance, and an in-place Restart button.
- Verified the new gate 8/8, regressions 40/40, and production build at 510,746 bytes.
- User browser verdict: "the game is great".

### 22:18 - Done-Check: verify feature-fuel-empty-and-rollover-game-over — PASS
- **Task**: feature-fuel-empty-and-rollover-game-over (branch `feature/fuel-empty-and-rollover-game-over`)
- **Mode**: verify
- **Status**: PASS
- **File**: tests/feature-fuel-empty-and-rollover-game-over.donecheck.test.js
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

### 22:09 - Done-Check: init feature-fuel-empty-and-rollover-game-over — RED-BASELINE-OK
- **Task**: feature-fuel-empty-and-rollover-game-over (branch `feature/fuel-empty-and-rollover-game-over`)
- **Mode**: init
- **Status**: RED-BASELINE-OK
- **File**: tests/feature-fuel-empty-and-rollover-game-over.donecheck.test.js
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

### 21:38 - Done-Check: verify feature-obstacles-fuel-and-difficulty-ramp — PASS
- **Task**: feature-obstacles-fuel-and-difficulty-ramp (branch `feature/obstacles-fuel-and-difficulty-ramp`)
- **Mode**: verify
- **Status**: PASS
- **File**: tests/feature-obstacles-fuel-and-difficulty-ramp.donecheck.test.js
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

### 21:29 - Done-Check: verify feature-obstacles-fuel-and-difficulty-ramp — PASS
- **Task**: feature-obstacles-fuel-and-difficulty-ramp (branch `feature/obstacles-fuel-and-difficulty-ramp`)
- **Mode**: verify
- **Status**: PASS
- **File**: tests/feature-obstacles-fuel-and-difficulty-ramp.donecheck.test.js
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

### 21:05 - Done-Check: init feature-obstacles-fuel-and-difficulty-ramp — RED-BASELINE-OK
- **Task**: feature-obstacles-fuel-and-difficulty-ramp (branch `feature/obstacles-fuel-and-difficulty-ramp`)
- **Mode**: init
- **Status**: RED-BASELINE-OK
- **File**: tests/feature-obstacles-fuel-and-difficulty-ramp.donecheck.test.js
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

### 20:58 - Done-Check: init feature-obstacles-fuel-and-difficulty-ramp — MISSING
- **Task**: feature-obstacles-fuel-and-difficulty-ramp (branch `feature/obstacles-fuel-and-difficulty-ramp`)
- **Mode**: init
- **Status**: MISSING
- **File**: tests/feature-obstacles-fuel-and-difficulty-ramp.donecheck.test.js
- **Output**:
  ```
  No done-check file created yet.
  ```

### 20:46 - Done-Check: verify feature-3d-vehicle-and-terrain-streaming — PASS
- **Task**: feature-3d-vehicle-and-terrain-streaming (branch `feature/3d-vehicle-and-terrain-streaming`)
- **Mode**: verify
- **Status**: PASS
- **File**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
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

### 20:37 - Done-Check: verify feature-3d-vehicle-and-terrain-streaming — PASS
- **Task**: feature-3d-vehicle-and-terrain-streaming (branch `feature/3d-vehicle-and-terrain-streaming`)
- **Mode**: verify
- **Status**: PASS
- **File**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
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

### 14:56 - Done-Check: verify feature-3d-vehicle-and-terrain-streaming — PASS
- **Task**: feature-3d-vehicle-and-terrain-streaming (branch `feature/3d-vehicle-and-terrain-streaming`)
- **Mode**: verify
- **Status**: PASS
- **File**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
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

### 14:51 - Done-Check: verify feature-3d-vehicle-and-terrain-streaming — PASS
- **Task**: feature-3d-vehicle-and-terrain-streaming (branch `feature/3d-vehicle-and-terrain-streaming`)
- **Mode**: verify
- **Status**: PASS
- **File**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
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

### 14:45 - Done-Check: verify feature-3d-vehicle-and-terrain-streaming — PASS
- **Task**: feature-3d-vehicle-and-terrain-streaming (branch `feature/3d-vehicle-and-terrain-streaming`)
- **Mode**: verify
- **Status**: PASS
- **File**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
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

### 14:44 - Done-Check: verify feature-3d-vehicle-and-terrain-streaming — PASS
- **Task**: feature-3d-vehicle-and-terrain-streaming (branch `feature/3d-vehicle-and-terrain-streaming`)
- **Mode**: verify
- **Status**: PASS
- **File**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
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

### 20:47 IST — M1–M3 committed to `v2/3-DimensionalGame` (`a2fb3c0`)

User confirmed browser check round 3 ("looks good") and authorised the commit. 40 files,
6,400 insertions.

**Branch question resolved.** All three candidate tips —
`feature/3d-scaffold-lit-terrain-chase-camera` (hook-created, local only),
`v2/3-DimensionalGame` (DEC-2's target, pushed), and `main` — sat at the same commit `3c72b6d`,
verified with `git rev-parse` and an empty `git diff` between them. So switching was zero-risk
and the working tree carried over intact. Committed to `v2/3-DimensionalGame` per DEC-2 rather
than to the branch a hook happened to leave HEAD on. **Not pushed** — no push without an explicit
request.

**Excluded from the commit,** now in `.gitignore`: `.claude/task-state/` and
`tests/.done-check-state/` are hook bookkeeping, and the durable evidence those runs produce
lives in the tracked `LOG.md` / `TASKS.md`. `node_modules/` and `dist/` likewise. Verified nothing
matching those paths was staged. `package-lock.json` **is** committed, deliberately.

Pre-commit gates, run on the committed tree: done-check **16/16 PASS, exit 0**; build check
**PASS, exit 0**, bundle 491,801 B.

Follow-up applied after the commit: `.claude/plans/3d-rewrite-execution-plan.md` still said
"equal-status fallback" for the `C` camera key — self-contradictory, since a fallback is by
definition not equal-status. It was the last of six such instances and the edit had been blocked
twice by a classifier outage during the earlier sweep. Now reads "co-equal", matching the other
five. Uncommitted.

### 20:38 IST — Hardened the check script; covered the MathUtils degenerate guards

Two findings from the no-slop review, both real:

- **Unguarded `cd` in `.claude/checks/3d-build-check.sh`.** With `set -u` but no `set -e`, a
  failed `cd hill_climb_racer_3d` fell through and ran `npx tsc` at the repo root — which has no
  tsconfig — so a *missing directory* was reported as "TypeScript compilation failed". Every `cd`
  is now guarded with its own message. While there, the script's hidden dependency on the
  caller's cwd was removed: paths resolve from the script's own location, so it behaves
  identically from the repo root, from `.claude/checks/`, or by absolute path. **Verified by
  running it from `/tmp`** — same `RED-CHECK: PASS`, same bundle size.
  *Precision about what the negative control proved:* removing `package.json` produced
  `RED-CHECK: FAIL - …/package.json does not exist`, i.e. a precise message instead of the old
  misleading one. That exercises check 1, not the `cd` guard itself — since checks 1–2 confirm
  the directory's contents first, the `cd` guard is now defence-in-depth against permission or
  race failures rather than the primary path. Not claiming more than was tested.
- **`MathUtils` degenerate guards were untested.** `smoothingFactor(halfLife <= 0)` and
  `smoothstep(edge0 === edge1)` are pure, trivially assertable, and covered by nothing. Both now
  have tests, including that `smoothingFactor` returns 1 rather than `NaN` (a NaN would silently
  poison a camera position for the rest of the session), that a longer half-life smooths less per
  step, and that **two half-steps land where one whole step does** — the frame-rate-independence
  property the helper exists for, which a raw per-frame constant would fail.

Gates after the changes: done-check **16/16 PASS, exit 0**; build check **PASS**, bundle
491,801 B (unchanged — the shipped code is untouched; the edits were a shell script and tests).

### 15:02 IST — Docs rewritten for cold pickup by another agent

Requested: make the docs detailed enough for another agent to use. The `update-docs` skill was
unavailable (classifier down), so this was done directly.

- **`AGENTS.md` rewritten as the cold-start doc.** Was 5 bullets; now a full onboarding pass:
  what the repo is, how to run and verify both games, the two gates and the Git-Bash-vs-WSL trap,
  the pipeline failure modes with their scar references, the **six architecture invariants**, a
  **per-frame data-flow trace** through `Game.frame()` (including why `applySuspension` must run
  before `applyDrive`), a **module responsibility table**, a table of deliberately-unconsumed
  symbols so they aren't deleted as dead, and the doc-vs-code precedence rule.
- **`DESIGN.md` gained a Camera section** — it predated the heading-following rewrite and still
  described the world-axis rig. Now covers the yaw-only choice, why rotation smoothing is free,
  and the camera/steering-sign coupling with its derivation.
- **`DESIGN.md` "Still to build" became fixed contracts** for M4–M7, so the remaining milestones
  cannot reopen settled decisions: jump as velocity injection (no second state machine),
  `CHASSIS_CLEARANCE` reserved for log clearance, `C` as an equal-status camera key from day one,
  `flipped` wired to GAMEOVER rather than recomputed, dev tools DEV-gated.
- **`scars.md` SCAR-6 added** — the mirrored-steering bug shipped through a *green* gate because
  the assertion restated the implementation. Also records the flip-test near-miss where a failing
  test almost prompted "fixing" correct physics. This scar was referenced from `AGENTS.md`, so it
  had to exist rather than dangle.
- **`CLAUDE.md` + `.claude/memory/project_overview.md`**: both asserted the 3D work sits on
  `v2/3-DimensionalGame` as settled fact, contradicting `HANDOFF.md`/`TASKS.md` in the same diff.
  Both now state the real position — HEAD is the local-only
  `feature/3d-scaffold-lit-terrain-chase-camera`, the intended branch has no 3D code, everything
  is uncommitted — and tell the reader to get the branch from git, not from a doc. Closed by
  sweeping `grep -rn "v2/3-DimensionalGame" --include="*.md"`, not by fixing only the two files
  named in the review: remaining hits are in `decisions.md` DEC-2 and `.claude/plans/`, which
  state *intent* in a decision record and a plan and are correct as such.

No code changed in this entry, so the 14:56 gate results stand (14/14 PASS, exit 0, bundle
491,801 B) rather than being re-claimed.

### 14:56 IST — `flipped` was write-only; now asserted. Stale constants header fixed.

- **`flipped` / `flipTimer` / `FLIP_GRACE_TIME` were computed every step and read by nothing.**
  `Game`, `Vehicle`, and the tests all ignored them; the existing flip test only covered the
  pure `isFlipAngleExceeded()` helper, never the timer. Rather than delete machinery M6's
  GAMEOVER state needs, the done-check now consumes it: a new test launches the vehicle 120m up,
  holds lean so pitch integrates freely, and asserts both that a sustained inversion sets
  `flipped` **and** that one step past the threshold does not (proving `FLIP_GRACE_TIME` is
  honoured, so a survivable mid-air tumble doesn't kill the run). `flipped` also carries an
  in-code note that M6 wires it up, mirroring how `CHASSIS_CLEARANCE` is justified.
- **Writing that test surfaced a trap worth recording.** The first version asserted
  `isFlipAngleExceeded()` on the *instantaneous* attitude after 3s of held lean — and failed.
  Not a physics bug: pitch integrates as ~1.3t², so by t=3s the chassis has spun through several
  full rotations and the sampled phase is near-upright as often as inverted. The meaningful
  property is the **longest continuous** inversion, so the test now walks the flight step by step
  and tracks that. A test that samples a rotating body at one arbitrary instant is measuring
  phase, not behaviour.
- **`constants.ts`'s header comment was stale on two counts:** it claimed `GRAVITY`,
  `SPRING_CONSTANT`, `DAMPING` and `FLIP_ANGLE_THRESHOLD` were "deliberately absent" (all four
  have been defined since M3) and that "nothing here is dead" (`CHASSIS_CLEARANCE` is unused by
  design). Now names what is genuinely still absent — the fuel and difficulty scalars, which
  arrive with M6 — and states the `CHASSIS_CLEARANCE` exception explicitly.

Gates re-run on the current tree: done-check **14/14 PASS, exit 0**; build check **PASS, exit 0**,
bundle 491,801 B (unchanged — the edits were a test, a comment, and a doc-comment).

### 14:51 IST — Four code-quality fixes from the no-slop review

First review round to flag the **source tree** rather than the docs. All four were real:

- **Dead public method.** `InputManager.isHeld()` was called from nowhere in `src/` or
  `tests/` — `axis()` is the only accessor in use. Removed. (`CHASSIS_CLEARANCE` is also
  unused but stays: it is documented in `HANDOFF.md` and `task.md` as deliberately fixed in
  M3 so M4's log-clearance work cannot force an M3 redo.)
- **Duplicated wheel offsets — the dangerous one.** `Vehicle.ts` declared its own copy of the
  four wheel anchor offsets, parallel to `WHEEL_OFFSETS` in `VehiclePhysics.ts`. The *order*
  is load-bearing: `Vehicle.update()` maps `getWheelCompressions()[i]` onto `wheels[i]`, so a
  reordering of either list would silently animate the wrong corner of the car — no crash, no
  type error, just subtly wrong suspension. `WHEEL_OFFSETS` is now exported and imported, so
  there is one source of truth.
- **Unguarded WebGL context creation.** `new WebGLRenderer()` throws where WebGL is
  unavailable (no hardware acceleration, blocklisted driver, disabled in settings, headless
  browser). Uncaught, that produced a blank page and a raw three.js stack — useless to a
  player. `main.ts` already had the right pattern for the missing-canvas case; construction is
  now wrapped to show "what failed, what to do" and still re-throws so the stack survives for
  whoever debugs it. The panel is built with inline styles on `document.body`, deliberately,
  since the thing that failed may be the renderer itself.
- **Two stale comments.** `VehicleInput.ts` claimed lean "shares the steer keys' vertical
  siblings" while binding Q/E on the next lines; it now states the real reason (Q/E so holding
  throttle over a jump does not involuntarily pitch the nose). `TerrainChunk.ts` claimed its
  bounding sphere was "from M2, for streaming decisions", but `TerrainManager` decides purely
  from chunk indices and never reads it — the call stays because *three* needs it for frustum
  culling, and the comment now says that.

Gates re-run after the changes (these were real code edits, not docs): done-check **13/13
PASS, exit 0**; build check **PASS, exit 0**, bundle 491,801 B.

### 14:45 IST — Chase camera now follows the car's heading (user-reported: "POV is in one direction only")

`ChaseCamera.computeDesired()` built its offset from world axes (`p.z - CHASE_DISTANCE`), so
the camera always sat on world -Z looking down +Z. Turn the car and the view did not turn with
it — the car drove sideways out of frame while the camera kept staring the original way.

**Fix:** the offset is now taken along the target's own facing direction. `ChaseCamera` reads
the heading off the target quaternion (`Euler.setFromQuaternion(q, 'YXZ').y`, the same ordering
`VehiclePhysics` composes orientation with, so `.y` is exactly the heading that went in), and
places itself `CHASE_DISTANCE` behind along that vector, aiming `CHASE_LOOK_AHEAD` further
along it. `Game` now copies `physics.orientation` onto `followTarget` as well as position —
without that the rig has no heading to read and silently falls back to the old behaviour.

**Yaw only, on purpose.** Pitch and roll are discarded. The chassis pitches and rolls
constantly on rough ground, and feeding that into the chase view tilts the horizon — that is
the nausea the cockpit rig has to damp in M5, and the chase rig should not have it at all. A
second test locks this in: with the target pitched 0.5rad and rolled 0.6rad, the camera's
right-vector must stay horizontal (`|right.y| < 0.05`).

**Rotation is smoothed for free.** Only the *desired* pose snaps to the new heading; the camera
still lerps toward it at `CHASE_POSITION_HALF_LIFE`, so it swings round behind the car instead
of teleporting.

**Steering sign is unaffected — checked, not assumed.** With a heading-following rig the camera
right-vector is `(-cos h, 0, sin h)` while `d(forward)/dh = (cos h, 0, -sin h)`, i.e. exactly
its negation. So a right press must still *decrease* heading, identical to the world-locked
case, and the 14:31 steering fix stays correct in both. The steering test's rationale comment
was updated, since "screen-right is world -X" is now only true at the start heading rather than
universally.

**Gate:** red first (`facing +X, camera x is 0.00; expected ~-22`), then green — done-check
**13/13 PASS** (exit 0), build check **PASS**, bundle 490,935 B.

Not done here: a true first-person/cockpit view is still M5. This is the third-person chase rig
turning with the car, which is what "the POV should move with the car" needs.

### 14:32 IST — D1 was incomplete: `QUICKSTART.md` still said arcade

D1 was marked `[x]` while `QUICKSTART.md` still told the reader to edit
`arcade.color.ORANGE` and stated "**Arcade** is the only dependency". Both now corrected:
the colour tweak points at `vehicle.py:165`'s real `ORANGE = (255, 165, 0)` RGB tuple, and
the dependency line names pygame (noting Pillow/PyInstaller are for image support and
packaging, not for running the game).

**Why it was missed:** the fix list was hand-copied into the plan from a first grep, and
`QUICKSTART.md` was in that grep's output but never made it onto the list — so every
subsequent step worked from an incomplete enumeration and the `[x]` was applied against it.
Re-audited with `grep -rn -i arcade --include="*.md"`: the only surviving references are now
`COMPLETE_PROMPT.md` (deliberate — it is the historical spec), prose *describing* this
correction, and lowercase "arcade" meaning arcade-*style* gameplay in the 3D plans, which is
the correct use of the word. See `scars.md` SCAR-2.

### 14:31 IST — Fixed two bugs found by the user's browser test of M2+M3

Both were real, and both were things the automated gates had passed over.

**1. The world had a boundary; terrain was not continuous.** `TerrainManager` streamed on Z
only, and each `TerrainChunk` spanned a fixed `X ∈ [-120, +120]`. Steering off the line drove
the player over a visible edge into empty space.
- Chunks are now addressed on **both** axes (`TerrainChunk[ix,iz]`), tiles squared off to
  200×200m at 80×80 quads (~6.6k verts each), and the window is 2D via a new `CHUNKS_LATERAL`.
- `CHUNKS_LATERAL = 2`, not 1: at the 620m fog limit a 62° FOV on 16:9 spans roughly ±650m,
  so with only one lateral chunk the nearest side edge can sit ~200m out — barely fogged and
  plainly visible. 2 pushes the worst case to ~400m, where fog hides it. Window is 5×5 = 25
  chunks ≈ 164k verts; that cost is the deliberate trade for having no visible edges.
- `TerrainManager.update(z)` became `update(x, z)`, and `Game` passes both.

**2. Left/right steering was mirrored.** Derivable rather than guessable: the chase camera
sits at `p.z - CHASE_DISTANCE` looking toward **+Z**, so its right-hand axis is
`cross(up, backward)` = `cross((0,1,0),(0,0,-1))` = `(-1,0,0)`. Screen-right is world **-X**,
but `heading += steer` sent `forward.x = sin(heading)` toward **+X**. Now subtracted.

**Why the gates missed the steering bug — worth remembering:** the done-check asserted
`steer=+1 → +X`, so the test *encoded the bug as the requirement* and went green on broken
behaviour. Rewritten in terms of what the player sees (`pressing right → -X`, with the camera
derivation in the comment) so it cannot restate the implementation again.

**Proof the new test actually bites** (not just "passes after the fix"): reintroducing
`heading +=` makes it fail with `pressing right for 3s moved X by 42.894m; expected <-1m`.
Fix restored, verified by re-grep of the line.

Gates after both fixes: done-check **11/11 PASS**, build check **PASS** (bundle 490,591 B).
New test `M2: the world is continuous in every direction, not a Z-only corridor` walks a
diagonal route through negative X and Z asserting ground exists under the vehicle at every
waypoint. **Its limit, stated honestly:** it proves coverage *under the vehicle*, not that no
edge is visible at the horizon — the latter depends on `CHUNKS_LATERAL` versus fog distance
and is only checkable by eye.

### 14:30 - Done-Check: verify feature-3d-vehicle-and-terrain-streaming — PASS
- **Task**: feature-3d-vehicle-and-terrain-streaming (branch `feature/3d-vehicle-and-terrain-streaming`)
- **Mode**: verify
- **Status**: PASS
- **File**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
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

### 14:28 - Done-Check: verify feature-3d-vehicle-and-terrain-streaming — PASS
- **Task**: feature-3d-vehicle-and-terrain-streaming (branch `feature/3d-vehicle-and-terrain-streaming`)
- **Mode**: verify
- **Status**: PASS
- **File**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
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

### 14:22 IST — Doc-accuracy fixes from the no-slop review

Three defects in the docs themselves, all caught by the review gate rather than by me:
- **Wrong branch in the handoff's most operational field.** `HANDOFF.md` said the work was on
  `v2/3-DimensionalGame`. Actual HEAD is `feature/3d-scaffold-lit-terrain-chase-camera`,
  auto-created by the branch hook from an earlier `task.md` heading and never pushed. Fixed in
  `HANDOFF.md`, `TASKS.md`, and `task.md`, with the discrepancy called out rather than papered
  over — all 3D work is uncommitted, so the target branch is still an open decision. See
  `scars.md` SCAR-5.
- **Duplicated boilerplate.** The "Entries carry date AND time…" paragraph appeared twice in
  this file, the second copy orphaned mid-file above the 2026-07-31 entries. Removed.
- **Entries out of chronological order.** The 2026-08-03 section ran 14:19 → 14:10 → 14:03 →
  14:00 → 14:09 → 14:03, because the hook inserts at the top of its date section while
  hand-written entries were added afterwards. Re-sorted descending, the 2026-07-31 entries
  converted to the same shape, and the convention is now stated explicitly at the top of the
  file so the next reader knows which way it should read.

### 14:19 - Done-Check: verify feature-3d-vehicle-and-terrain-streaming — PASS
- **Task**: feature-3d-vehicle-and-terrain-streaming (branch `feature/3d-vehicle-and-terrain-streaming`)
- **Mode**: verify
- **Status**: PASS
- **File**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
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

### 14:10 IST — M2 + M3 delivered: terrain streaming + a drivable vehicle

Built the first genuinely interactive slice of the 3D game, gated end-to-end by the
guided-build pipeline.

**New code** (`hill_climb_racer_3d/src/`):
- `terrain/TerrainManager.ts` — streams `TerrainChunk`s in a bounded window
  (`CHUNKS_BEHIND`=1 … `CHUNKS_AHEAD`=3) around the vehicle's Z, disposing geometry on
  retirement. The 3D analogue of `terrain.py`'s `extend()` + `cleanup_old_terrain()`.
- `vehicle/VehiclePhysics.ts` — four independent height-sampled spring-dampers, drive/
  brake/steer/slope-resistance, terrain-derived attitude while grounded and free pitch
  integration while airborne, plus the exported pure `isFlipAngleExceeded()`.
  Holds **no** Three.js scene objects, which is what makes it headlessly testable.
- `vehicle/Vehicle.ts` — procedural chassis/cabin/4 wheels; visual wheel travel driven
  by real suspension compression. Reads physics, owns no simulation state.
- `vehicle/VehicleInput.ts` + `core/InputManager.ts` — held-key tracking on
  `event.code` (layout-independent), with a window-blur guard so alt-tabbing mid-throttle
  cannot leave the vehicle driving itself.
- `core/constants.ts` — M3 physics block appended, each ported constant carrying its 2D
  source value and the px→m / per-frame→per-second conversion used.
- `core/Game.ts` — rewired: the dummy `Object3D` follow target is now slaved to the
  vehicle, physics runs inside the pre-existing fixed-timestep accumulator.

**Verification** (both gates green, evidence in TASKS.md's Done-Check Log):
- `tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js` — 10 behavioural
  assertions, red before the build (`ERR_MODULE_NOT_FOUND: VehiclePhysics.ts`) and
  green after. Asserts bounded chunk count over 4km, that retired geometry really fires
  three's `dispose` event, that the chassis settles on its springs rather than sinking
  or floating, throttle/brake/steer effects including steer *direction*, that steering
  grip scales with speed, bit-identical determinism, the flip threshold, and gravity.
  Runs Node 24's native TS type-stripping against the real game source — no duplicated
  logic to drift.
- `bash .claude/checks/3d-build-check.sh` → `RED-CHECK: PASS`, bundle 490,363 bytes,
  `tsc --noEmit` clean under `strict` + `noUncheckedIndexedAccess`.

**Review-gate findings fixed before hand-off** (no-slop pass, 3 real defects):
- **Ordering bug:** `applyDrive` read `this.grounded` *before* `applySuspension` computed
  it, so throttle/steering were gated on the previous step's contact state — a visible
  one-step loss of control on landing. Reordered.
- **Stale ground sampling:** the hard-floor clamp compared against heights sampled before
  the horizontal move, letting the chassis clip into a rising slope at speed. Now
  re-samples after translating.
- **Unused generality:** `InputManager` took a configurable `target` but hard-wired its
  blur listener to `window`, so any non-window target would silently lose stuck-key
  protection. Parameter removed.
- Also: dropped a phantom `jump` field from the test's input state (jump is M4, and its
  presence implied otherwise), and strengthened the steering assertion, which previously
  would have passed with an inverted steer axis.

**Still not done:** obstacles (M4), camera switching (M5), HUD/fuel/game-over (M6),
polish (M7). There is no jump yet and no way to lose.

### 14:09 - Done-Check: verify feature-3d-vehicle-and-terrain-streaming — PASS
- **Task**: feature-3d-vehicle-and-terrain-streaming (branch `feature/3d-vehicle-and-terrain-streaming`)
- **Mode**: verify
- **Status**: PASS
- **File**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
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

### 14:03 IST — Pipeline correction: real breakdown + a gate that actually runs

Two earlier attempts at this work started writing code without the mandated
`task-breakdown` / `done-check` stages and were reverted at the user's instruction (see
`scars.md` SCAR-3). Corrected by:
- writing a real `task.md` (8 items: M1–M7 + D1), and
- discovering that its original `# Task:` heading made `done-check-runner.js` exit 0
  **silently** — `~/.claude/hooks/lib/task-slug.js` only accepts
  `Feature|Bugfix|UI|Docs|Refactor|Perf|Fix|Chore|Style|Test`. Retitled to
  `# Feature: 3D vehicle and terrain streaming`, which is what made the gate live.

### 14:03 - Done-Check: init feature-3d-vehicle-and-terrain-streaming — RED-BASELINE-OK
- **Task**: feature-3d-vehicle-and-terrain-streaming (branch `feature/3d-vehicle-and-terrain-streaming`)
- **Mode**: init
- **Status**: RED-BASELINE-OK
- **File**: tests/feature-3d-vehicle-and-terrain-streaming.donecheck.test.js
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

### 14:00 IST — Docs correction: the 2D game is pygame, not arcade

`CLAUDE.md`, `AGENTS.md`, `README.md`, and `.claude/memory/project_overview.md` all
described the 2D game as using the `arcade` library. It does not: `hill_climb_racer/main.py:2`
and `vehicle.py:3` both `import pygame`, `requirements.txt:5` pins `pygame==2.5.2`, and no
`import arcade` exists anywhere in the repo. Corrected (see `scars.md` SCAR-2).
`COMPLETE_PROMPT.md` keeps its Arcade references — it is the original build spec and is
accurate as a historical record — but now says the implementation diverged.

## 2026-07-31

### 16:49 IST
- Added timestamps (date + time, not just date) to LOG.md, HANDOFF.md, decisions.md, and scars.md, and to the global second-brain templates so this applies to future repos too.

### 16:47 IST
- Added `.claude/plans/` folder, root-level `decisions.md` and `scars.md` to the second-brain system (see decisions.md DEC-4); moved the 3D-rewrite plan out of global `~/.claude/plans/` into `.claude/plans/3d-rewrite-plan.md` (see decisions.md DEC-3, scars.md SCAR-1).

### 16:38 IST
- Created and pushed branch `v2/3-DimensionalGame` for the 3D rewrite.

### 16:34 IST
- `git init`, committed existing game + docs, pushed to GitHub as `main` (see decisions.md DEC-1).

### 16:27 IST
- Initialized second-brain docs (CLAUDE.md, AGENTS.md, LOG.md, HANDOFF.md, DESIGN.md, TASKS.md) and `.claude/memory/` for this project. Repo had no git yet at this point.
