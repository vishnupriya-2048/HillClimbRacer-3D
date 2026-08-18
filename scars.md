# Scars

Things that went wrong, were reverted, or cost time to figure out. Newest first.
Each entry: what happened, root cause, what to do differently.

Every entry carries date AND time (YYYY-MM-DD HH:MM TZ), not just a date, so
same-day entries still order correctly.

---

## SCAR-6 — A done-check asserted the implementation, so a real bug shipped through a green gate (2026-08-03 14:31 IST)

**What happened:** Left/right steering was mirrored — pressing right turned the car left. The
done-check had a dedicated steering test and it **passed**, because the assertion read
`steer=+1 → +X`. That is not the requirement; it is the buggy code restated as an expectation.
Ten green assertions, and the user found the bug in seconds by pressing a key.

**Root cause:** the assertion was written by reading the implementation and describing what it
did, rather than by asking what the *player* should experience. Any test written that way is
guaranteed to pass and guaranteed to be worthless — it can only fail if the code stops doing what
it currently does, which is the opposite of what a gate is for.

A second instance in the same session, caught before it shipped: a flip test asserted
`isFlipAngleExceeded()` on the *instantaneous* attitude after 3s of held lean. Pitch integrates as
~1.3t², so by then the chassis had spun through several rotations and the sampled phase was
near-upright as often as inverted. The test failed against correct code, and the tempting move was
to "fix" the physics. The real property was the **longest continuous** inversion.

**Do differently:**
- Phrase every assertion as the observable requirement — "pressing right moves the car to the
  player's right", not "steer=+1 increments heading". Put the derivation in a comment so the next
  reader can check the reasoning rather than trusting the number.
- **Prove a regression test bites**: reintroduce the bug and watch it fail. Doing that here
  produced `pressing right for 3s moved X by 42.894m; expected <-1m` — that output *is* the proof
  the test is real. A test that has only ever been seen passing has not been tested.
- When a test fails against code you believe is correct, suspect the assertion first. Sampling a
  rotating body at one arbitrary instant measures phase, not behaviour.

---

## SCAR-5 — HEAD drifted onto a hook-created branch, and the docs kept asserting the old one (2026-08-03 14:22 IST)

**What happened:** All 3D work was believed to be on `v2/3-DimensionalGame` (the branch DEC-2
designates, and the only one pushed to `origin`). Actual HEAD was
`feature/3d-scaffold-lit-terrain-chase-camera` — created locally by the `PostToolUse` branch
hook from an early `task.md` heading, never pushed. `HANDOFF.md` asserted the wrong branch in
its single most operational field, and a `git branch --show-current` run earlier in the same
session had returned `v2/3-DimensionalGame`, so the drift happened mid-session and unnoticed.
A third name, `feature/3d-vehicle-and-terrain-streaming`, appears throughout the done-check
logs because the runner derives it from `task.md`'s heading — that branch never existed at all.

**Root cause:** two independent things derive a branch name from `task.md`'s H1 (the branch
hook and the slug lib), so retitling the H1 to make the done-check gate work *also* changes
what the tooling thinks the branch should be. Nothing reconciles that against real HEAD, and
`HANDOFF.md`'s branch field was hand-maintained, so it recorded intent rather than fact.

**Do differently:** read the branch from `git rev-parse --abbrev-ref HEAD` when writing it into
any doc — never from memory, intent, or a previous doc. Re-check HEAD after any `task.md`
retitle, since that is what moves the tooling's idea of the branch. Cheap to fix here only
because nothing was committed yet; a commit onto the wrong local branch would have needed a
cherry-pick to undo.

---

## SCAR-4 — A done-check gate that silently verified nothing (2026-08-03 14:03 IST)

**What happened:** `task.md` was written with the heading `# Task: 3D rewrite of Hill Climb
Racer…`. Running `node ~/.claude/hooks/done-check-runner.js init` printed **nothing** and
exited **0**. That reads exactly like success. It was not: the gate had silently declined to
do anything, and would have kept doing so for the entire build.

**Root cause:** `~/.claude/hooks/lib/task-slug.js` matches only
`^#\s+(Feature|Bugfix|UI|Docs|Refactor|Perf|Fix|Chore|Style|Test):`. Anything else returns
`null`, and both the runner and the branch hook treat `null` as "no task in flight, stay
quiet" — a deliberate tolerance so they don't nag while `task.md` is still being drafted.
The failure mode is that a *typo'd or creatively-named* heading is indistinguishable from
having no task at all, and it fails **open**, not closed.

**Do differently:** never treat a silent exit 0 from `init` as a red baseline. A genuine
baseline prints `DONE-CHECK: red baseline confirmed`, and writes a `RED-BASELINE-OK` entry to
`TASKS.md`'s Done-Check Log plus a state file at
`tests/.done-check-state/<slug>.json`. Check for one of those artifacts before believing the
gate is live. Use only the accepted heading types.

---

## SCAR-3 — Started implementing twice without running the mandated pipeline (2026-08-03 14:00 IST)

**What happened:** On a task explicitly framed as "follow the workflow I've given you," code
was written straight into `hill_climb_racer_3d/` twice before the pipeline's breakdown and
done-check stages had been run. The user stopped the work and asked for a revert both times.
The second revert threw away a working, typechecking milestone-1 scaffold.

**Root cause:** The architecture plan already existed and had been approved (DEC-2), which
made the work *feel* pre-planned and the remaining pipeline stages feel redundant.
`~/.claude/workflow.md` step 2 is explicit that a plan is only step 3 of 8 — `task-breakdown`
comes first and the red done-check second, and "the plan already exists" satisfies neither.
No `task.md` existed at all, so the PostToolUse gate hook had nothing to key off and stayed
silent, removing the one signal that would have caught it.

**Do differently:** an approved architecture plan is not a breakdown and not a gate. Before
the first line of implementation on any non-trivial task: `task.md` exists with an accepted
heading type, and `init` has printed a real `RED-BASELINE-OK`. If either is missing, that is
the next action — not the code.

---

## SCAR-2 — Docs described the 2D game as `arcade` for months; it is `pygame` (2026-08-03 14:00 IST)

**What happened:** `CLAUDE.md`, `AGENTS.md`, `README.md`, and
`.claude/memory/project_overview.md` all stated the 2D game was built with the Python
`arcade` library. The code imports **pygame** (`hill_climb_racer/main.py:2`,
`vehicle.py:3`), `requirements.txt:5` pins `pygame==2.5.2`, and there is no `import arcade`
anywhere in the repo. A `pip install arcade` from those instructions would install an unused
library and still not run the game.

**Root cause:** `COMPLETE_PROMPT.md`, the original build spec, specifies "Arcade 2.6.17". The
implementation was evidently built or ported to pygame instead, and every doc derived from the
spec inherited the spec's claim rather than the code's reality. Nothing cross-checked docs
against `requirements.txt`.

**Compounding factor worth remembering:** a no-slop hook run flagged this area and demanded
the change be made in the **wrong direction** — "change pygame → arcade in HANDOFF.md" — because
it trusted the majority of the docs over the source. Applying it would have propagated the
error into the one file that was correct.

**Do differently:** when docs and code disagree about a dependency, `requirements.txt` and the
actual `import` statements win — always verify against those before "fixing" a doc, including
when a tool or checklist tells you to. `COMPLETE_PROMPT.md` keeps its Arcade references
deliberately: it is a historical spec, not a description of current state, and now says so.

**Follow-up, 2026-08-03 14:32 IST — the fix was itself marked done while incomplete.**
`QUICKSTART.md` still said "**Arcade** is the only dependency" and pointed at
`arcade.color.ORANGE` after D1 had been ticked `[x]`. The file *was* in the original grep
output; it just never made it onto the hand-copied list in the plan, and every later step
trusted that list instead of the repo. **Close a sweep by re-running the search, not by
re-reading your own list** — `grep -rn -i arcade --include="*.md" .` takes a second and is the
only thing that actually proves a rename is complete. Applies to any find-and-replace across
docs, not just this one.

---

## SCAR-1 — Plan file saved to global ~/.claude instead of the repo (2026-07-31 16:46 IST)

**What happened:** Plan-mode wrote the 3D-rewrite plan to `~/.claude/plans/keen-stirring-lemon.md` (the harness's default per-user location) instead of anywhere in the project repo. User had to catch this and ask for it to be moved.

**Root cause:** Plan-mode's default save location is global by design; nothing was moving repo-relevant plans into the repo afterward.

**Do differently:** Second-brain init now provisions `.claude/plans/` in every repo (see `decisions.md` DEC-4). Any plan-mode output should be copied into that folder as part of finishing the plan, and the global copy deleted, before considering planning "done."
