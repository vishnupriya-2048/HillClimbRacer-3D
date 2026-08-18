# HillClimbRacerV1

Procedurally-generated hill-climbing racing game. Two implementations live side by side:

| Dir | Version | Stack | State |
|-----|---------|-------|-------|
| `hill_climb_racer/` | v1, 2D side-scroller | Python + **pygame** | Complete, playable |
| `hill_climb_racer_3d/` | v2, 3D | TypeScript + Three.js + Vite | **In progress — M3 of 7** |

The 2D game is the reference/fallback and is **not** edited by 3D work.

## v1 — 2D game (`hill_climb_racer/`)

### Stack
- Python (version pinned via `.python-version`)
- **`pygame`** (`pygame==2.5.2`, see `hill_climb_racer/requirements.txt`)
- venv at `venv/`

> Earlier revisions of this file, `AGENTS.md`, and `README.md` said this game used the
> `arcade` library. That was wrong — `main.py` and `vehicle.py` both `import pygame` and
> arcade is not a dependency. `COMPLETE_PROMPT.md` still specifies Arcade because it is the
> original build **spec**; the implementation diverged from it. See `scars.md` SCAR-2.

### Structure
```
hill_climb_racer/
├── main.py        # Game loop and UI
├── vehicle.py     # Car physics and rendering
├── terrain.py     # Terrain generation and collision
├── physics.py     # Constants and physics utilities
└── requirements.txt
```

### Setup
```bash
cd hill_climb_racer
python -m venv venv
venv\Scripts\activate   # Windows
pip install -r requirements.txt
python main.py
```

## v2 — 3D game (`hill_climb_racer_3d/`)

### Setup
```bash
cd hill_climb_racer_3d
npm install
npm run dev        # dev server, opens a browser
npm run build      # tsc --noEmit && vite build
npm run preview    # serve the production build
```

### Controls (as of M3)
- **W / ↑** throttle, **S / ↓** brake and reverse
- **A / ←**, **D / →** steer
- **Q / E** lean back / forward (only bites while airborne)

Jump, camera switching, and the HUD do not exist yet — they are M4/M5/M6.

### Structure
```
hill_climb_racer_3d/src/
├── main.ts                 # entry point
├── core/
│   ├── Game.ts             # orchestrator: scene, systems, fixed-timestep loop
│   ├── constants.ts        # all tuning constants, grouped by milestone
│   └── InputManager.ts     # held-key tracking (event.code, layout-independent)
├── scene/                  # SceneSetup (renderer/camera/resize), Lighting, Sky
├── terrain/
│   ├── HeightSampler.ts    # analytic height+normal — ground truth for mesh AND physics
│   ├── TerrainChunk.ts     # one displaced grid mesh
│   └── TerrainManager.ts   # streams chunks ahead, disposes behind
├── vehicle/
│   ├── VehiclePhysics.ts   # 4 spring-dampers, attitude, flip — no Three.js scene objects
│   ├── Vehicle.ts          # procedural meshes, reads physics
│   └── VehicleInput.ts     # keys -> normalised control state
├── camera/ChaseCamera.ts
├── ui/styles.css
└── utils/MathUtils.ts
```

### Non-negotiable invariants
Breaking any of these causes bugs that are expensive to trace. Detail in `HANDOFF.md`.
1. Physics samples `HeightSampler`, never the rendered mesh.
2. Terrain normals come from the sampler — never `computeVertexNormals()` per chunk.
3. Physics is stepped only from `Game`'s fixed-timestep accumulator.
4. `VehiclePhysics` imports no Three.js scene objects, so it stays headlessly testable.

## Verification

There is **no automated suite for the 2D game** — verification is running it and playing.

The 3D game has two gates, both of which must pass before a milestone is called done:
```bash
node ~/.claude/hooks/done-check-runner.js verify   # behavioural, per-milestone
bash .claude/checks/3d-build-check.sh              # typecheck + prod build + bundle size
```
Run the second through **Git Bash** — `bash` from PowerShell here resolves to WSL, which has
no `/bin/bash`. Neither gate can judge whether the game *feels* right; that is a human
browser check, per milestone (`decisions.md` DEC-6).


## Notes
- Git repo with remote `origin`. `main` is the 2D baseline. **The 3D work's branch is an open
  question, not a settled fact** — HEAD is currently the local-only
  `feature/3d-scaffold-lit-terrain-chase-camera`, `v2/3-DimensionalGame` is what
  `decisions.md` DEC-2 intends and is the one pushed to `origin` but has **no** 3D code on it,
  and everything under `hill_climb_racer_3d/` is still uncommitted. Read `HANDOFF.md`'s branch
  warning before committing, and get the branch from `git rev-parse --abbrev-ref HEAD` rather
  than from any doc (`scars.md` SCAR-5).
- `task.md` holds the live milestone breakdown — read it before starting 3D work.
- See `README.md` for 2D gameplay/controls, `COMPLETE_PROMPT.md` for the original v1 spec,
  `.claude/plans/` for the 3D architecture and execution plans.
