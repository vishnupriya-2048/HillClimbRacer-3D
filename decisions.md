# Decisions

Newest entry first. Each entry is self-contained: read only the latest entry to
understand current state — it inline-summarizes any prior decisions it builds
on rather than requiring you to open them. Older entries are kept below for
history/audit, referenced by their `#DEC-N` id.

Every entry carries date AND time (YYYY-MM-DD HH:MM TZ), not just a date, so
same-day entries still order correctly.

---

## DEC-9 — Difficulty is radial exploration distance, not Z-only (2026-08-19 00:40 IST)

A single `explorationDistance(x, z) = Math.hypot(x - VEHICLE_START_X, z - VEHICLE_START_Z)` in
`core/difficulty.ts` is now the one source of truth every difficulty consumer reads — terrain
scale, `chunkDifficulty` (now keyed on both chunk indices, not Z alone), fuel-planning pace, and
the HUD's odometer (`Game.furthestExplorationDistance`, replacing the Z-only `furthestZ`).
`OBSTACLE_CHUNKS_LATERAL` also rose from 1 to 2 to match terrain's `CHUNKS_LATERAL`, so obstacles
stream exactly as far sideways as the ground does.

**Why:** the user's own words — "the game currently has obstacles and refuelling only in one
direction (fixed direction)". Read from source rather than assumed: three independent Z-only
distance reads (`difficultyAt(z - VEHICLE_START_Z)` in three places) meant driving -Z or purely
laterally never raised difficulty, obstacle density, or terrain scale at all. This is Slice 1 (M8)
of a 5-slice arc (`task.md`) turning the game exploratory in every direction, progressively harder
over time with new hazard types, and giving it a day/night cycle — see `task.md` for the other
four slices' 6-step briefs.

**Building on:** [[DEC-8]] (distance-based difficulty ramp through terrain/gravity/fuel) — this
changes what "distance" means (radial vs. Z-only), not whether the ramp exists.

**Evidence:** done-check red baseline 7/7 failing for real reasons (2026-08-19 00:20 IST, one a
genuine cross-check disagreement between `ObstacleField` and `ObstacleSpawner.footprintBlocked` on
an off-axis chunk, not an import crash), green 7/7 after implementation. Full regression
`node --test tests/*.donecheck.test.js`: 64/64 PASS. Build gate PASS, bundle 511,200 bytes (was
510,983 bytes). A straight +Z drive is provably unaffected: `VEHICLE_START_X = 0`, so
`explorationDistance` reduces to `|z - VEHICLE_START_Z|` — algebraically identical to the old
Z-only law — meaning the re-tuning the original slice breakdown anticipated needing turned out to
be unnecessary. **Human browser confirmation is still outstanding** (DEC-6 requires it before this
counts as fully done) — this implementation session had no browser available.

**How to apply:** any future work touching difficulty, obstacle density, terrain scale, or fuel
pace should read `explorationDistance`/`chunkDifficulty` rather than re-deriving a Z-only distance
— that regression is exactly what this decision closes. `FuelField` itself still marches a single
+Z chain (only its difficulty *read* went radial); replacing the chain architecture is Slice 2/M9.

---

## DEC-8 — Difficulty ramps by distance through terrain, gravity, and fuel pace (2026-08-03 23:42 IST)

The opening 600m remains byte-identical and approachable. Terrain height/grade then scales smoothly
to 1.6x at 4.4km, while fuel planning pace rises from 16 to 22m/s and retains a 10% maximum-speed
reserve. The ramp is a pure function of world distance, so frame rate, pausing, restart, and chunk
streaming cannot desynchronise it.

Uphill difficulty comes from physics rather than a level penalty: longitudinal gravity is
`g * grade / sqrt(1 + grade²)`. It opposes climbs, assists descents, and never exceeds gravity.

**Evidence:** late descents measure 62.4% steeper; fuel legs widen 208 -> 303.75m below a 337.5m
maximum; a 0.45-grade climb yields 13.99m/s versus 25.33m/s flat after two seconds. Gate 9/9,
regressions 48/48, build 510,983 bytes, and user browser verdict "its great".

---

## DEC-7 — Rollover is an 80°/0.8s gameplay failure, with in-place restart (2026-08-03 22:22 IST)

Fuel reaching zero ends the run immediately. A topple ends it when the chassis remains more than
80 degrees from world-up for 0.8 continuous seconds. Both feed a latched headless `GameState`;
GAMEOVER freezes simulation but keeps rendering the final scene, and only the Restart button begins
a clean run. Restart resets simulation/session state and deterministic fuel planning without a page
reload or renderer reconstruction.

The angle is deliberately a gameplay rule, not a claim about physical static tip onset. Real
rollover resistance depends on track width, centre-of-gravity height, and dynamic/tripped contact;
the custom heightfield model does not simulate enough rigid-body detail to derive one universal
physical degree value. The 0.8-second grace preserves quick airborne recovery while sustained
sideways or roof-down attitudes remain challenging.

**Evidence:** the slice gate is 8/8 PASS, prior behavioral suites are 40/40 PASS, the production
build is 510,746 bytes, and the user browser-confirmed the result at 22:22 IST.

---

## DEC-6 — 3D build is milestone-gated, with per-slice executable done-checks (2026-08-03 14:10 IST)

The 3D rewrite ships in 7 human-verified milestones (M1–M7, tracked in `task.md`), not as
one drop. Each slice needs **both** an executable done-check that is red before the work
and green after, **and** a browser confirmation by the user, because a real-time game's
*feel* cannot be asserted programmatically. No rolling forward past an unconfirmed
milestone. M1–M3 are done as of this entry.

**Building on:** [[DEC-2]] (Three.js + TypeScript + Vite, custom heightfield suspension with
no physics engine, procedural obstacle geometry) — this decides *how that gets delivered
and proven*, not what it is.

**Why:** M1 shipped a static lit world with no vehicle and no input layer, and the user's
reaction — "terrain but I can't do anything… no response to keys" — showed that a milestone
which is correct-by-scope can still be unjudgeable in isolation. M2 and M3 were therefore
merged into one slice, since driving feel cannot be assessed on a single 200m static chunk.
Two earlier attempts also began coding without the pipeline's breakdown/done-check stages
and were reverted ([[SCAR-3]]), which is what made the gate non-negotiable rather than
nice-to-have.

**How to apply:**
1. Retitle `task.md`'s H1 to the in-flight slice using a type the slug lib accepts
   (`Feature|Bugfix|UI|Docs|Refactor|Perf|Fix|Chore|Style|Test`) — a `# Task:` heading makes
   the gate exit 0 silently and verify nothing.
2. Write the done-check, run `done-check-runner.js init`, and confirm `RED-BASELINE-OK`
   **before** any implementation. A `SUSPICIOUS-PASS` means the test is a tautology.
3. Assert behaviour, not file existence. Done-checks import the real `.ts` source through
   Node 24 type-stripping so there is no parallel copy of the logic to drift.
4. Build, then `verify` (must PASS) plus `3d-build-check.sh` (must PASS), then hand to the
   user for the browser check.

**Design constraints this locks in** (each would otherwise force a mid-build rewrite —
they came out of an adversarial review of the plan):
- Terrain normals analytic from `HeightSampler`, never `computeVertexNormals()` per chunk.
- Physics stepped only from the fixed-timestep accumulator, never raw frame time.
- Chassis attitude from an explicit pitch/roll construction (front/rear and left/right
  midpoints), not a least-squares fit through 4 disagreeing samples.
- `VehiclePhysics` holds no Three.js scene objects, so it stays headlessly testable.
- Vehicle geometry constants fixed in M3, before M4's obstacle work consumes them.
- Shift+Tab ships with a **co-equal** `C` binding in M5 (not a fallback), since Shift+Tab is reverse
  tab-order navigation and `preventDefault()` is unreliable once focus leaves the canvas.

---

## DEC-5 — Timestamp all second-brain logs with date + time, not just date (2026-07-31 16:49 IST)

`decisions.md`, `scars.md`, `LOG.md`, and `HANDOFF.md`'s "Last Updated" now carry a real date **and** time (e.g. `2026-07-31 16:49 IST`), not a bare date. Applied to this repo's files and baked into the global second-brain templates (`~/.claude/hooks/init-second-brain-hook.js`, `init-second-brain` skill) so future repos get it by default.

**Building on:** [[DEC-4]] (introduced `.claude/plans/`, `decisions.md`, `scars.md` as a standing convention) — this refines that convention's logging granularity.

**Why:** Bare dates make same-day entries impossible to order and lose precision needed for proper logging, per user request.

**How to apply:** Every new entry in any second-brain log file must get its timestamp from the actual current time (e.g. `date "+%Y-%m-%d %H:%M %Z"`), never a guessed or omitted time.

---

## DEC-4 — Second-brain convention: /plans folder, decisions.md, scars.md (2026-07-31 16:47 IST)

Added a standing structural convention to the second-brain system: a `.claude/plans/` folder holding every plan.md ever produced (only the most recent is referenced day-to-day unless history is needed), a single root-level `decisions.md` (this file) as the running decision log, and a root-level `scars.md` logging things that went wrong.

**Building on:** [[DEC-3]] (plan file was previously misplaced in the global `~/.claude/plans/`, now corrected to live in-repo) — this decision generalizes that fix into a permanent convention.

**Why:** So future work (by Claude or the user) never has to reconstruct "why did we do it this way" from scratch or search chat history — the latest `decisions.md` entry plus `scars.md` should be sufficient context on their own.

**How to apply:** Every new decision goes at the top of this file. Reference prior decisions by id + inline one-line summary, don't make the reader open old entries unless they want full history. `scars.md` gets an entry any time something broke, was reverted, or cost time to figure out. `.claude/plans/` accumulates one file per plan; only the latest is default-read.

---

## DEC-3 — Plans belong in the local repo, not global ~/.claude (2026-07-31 16:46 IST)

Plan-mode output and any repo-related docs must be saved inside this repo (under `.claude/plans/`), never left only in the global `~/.claude/plans/` directory.

**Why:** The 3D-rewrite plan was auto-saved by plan-mode to `~/.claude/plans/keen-stirring-lemon.md` (global, per-user location) instead of the project. User caught this and asked for it to move to the repo.

**How to apply:** Copy/write plan files into `.claude/plans/` in-repo; delete the global copy once moved.

---

## DEC-2 — 3D rewrite: Three.js + TypeScript, custom heightfield physics, procedural obstacles (2026-07-31 16:40 IST)

Building the v2 3D version of Hill Climb Racer on branch `v2/3-DimensionalGame` using **Three.js + TypeScript + Vite** (not Godot/Unity/Python-3D), with **custom raycast-against-heightfield suspension physics** (no Rapier/Cannon-es), and **procedural geometry** (cones/cylinders) for trees/logs rather than imported 3D assets. Full architecture in `.claude/plans/3d-rewrite-plan.md`.

**Why:** Three.js gives the best "high-end visual, low engine overhead" tradeoff and is trivially shareable via a browser link. A full physics engine fights the arcade suspension feel the original 2D game already tuned well (`SPRING_CONSTANT`/`DAMPING`/`FLIP_ANGLE_THRESHOLD`); a hand-written heightfield-sample model ports that feel directly into 3D. Procedural geometry avoids sourcing/importing external asset packs per the user's stated preference.

**How to apply:** Any future work on the 3D game should follow the module structure and milestone order in `.claude/plans/3d-rewrite-plan.md` unless a new decision here supersedes it.

---

## DEC-1 — Initial repo push to GitHub as `main` (2026-07-31 16:34 IST)

Initialized git in the (previously non-git) project folder, committed the existing 2D game + second-brain docs, and pushed to `https://github.com/ng-vishnupriya/capstone-project-hillclimbracer.git` as branch `main`. `venv/` and `__pycache__/` excluded via `.gitignore`.

**Why:** Project had no version control; user requested it be pushed to their GitHub repo as the baseline before further work (including the eventual 3D rewrite) begins.

**How to apply:** `main` is the baseline/2D-game branch. New feature work (e.g. the 3D rewrite) happens on separate branches such as `v2/3-DimensionalGame`.
