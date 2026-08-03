# Hill Climb Racer - Complete Development Prompt

> **Historical document — the implementation diverged from this spec.**
> This is the *original build prompt*, kept as a record of what was specified. It calls for
> the **Arcade** framework throughout; the game as actually built uses **pygame**
> (`hill_climb_racer/requirements.txt` pins `pygame==2.5.2`, and `main.py`/`vehicle.py`
> both `import pygame`). Arcade is not installed and not used.
> Treat the *design* here as authoritative and the *API/framework* details as superseded.
> See `CLAUDE.md` for the real stack and `scars.md` SCAR-2 for how the docs drifted.

## Overview
A 2D procedurally-generated hill climbing racing game built in pure Python using the Arcade game framework. Players navigate a car up and down increasingly difficult terrain without flipping, managing fuel and speed.

---

## Tech Stack

### Core Technology
- **Language**: Python 3.8+
- **Game Framework**: Arcade 2.6.17 (handles all rendering, input, windowing)
- **Physics**: Custom 2-wheel suspension model (no external physics engine needed)
- **Distribution**: PyInstaller (converts to standalone .exe/.app)

### Why Arcade?
- Pure Python (no C++ layer, no compilation)
- Built-in OpenGL rendering
- Fast, minimal setup
- Excellent for 2D games
- Ships as native executable

### Dependencies
```
arcade==2.6.17      # Game framework
PyInstaller==6.1.0  # Packaging
Pillow==10.0.0      # Image support (optional)
```

---

## Project Architecture

### File Organization
```
hill_climb_racer/
├── main.py              # 250 lines | Game loop, camera, HUD
├── vehicle.py           # 200 lines | Car physics, wheel suspension
├── terrain.py           # 150 lines | Procedural generation
├── physics.py           #  20 lines | All tunable constants
├── requirements.txt     # Dependencies
├── README.md           # Full documentation
└── QUICKSTART.md       # Quick reference guide
```

### Responsibility Separation

**main.py** (Game Controller)
- Window setup, game loop
- Camera system
- Terrain generation/cleanup
- HUD rendering
- Game state management
- Input routing

**vehicle.py** (Vehicle Physics)
- 2-wheel suspension model
- Force application (acceleration, braking, gravity)
- Collision response
- Flip detection
- Rendering

**terrain.py** (World Generation)
- Procedural terrain segments
- Height/slope queries
- Memory cleanup

**physics.py** (Constants)
- All tweakable parameters
- Physics equations references
- Utility functions

---

## Core Game Mechanics

### Physics Model: 2-Wheel Suspension

**Why 2-wheel instead of 4?**
- Simpler to understand and modify
- Naturally creates tilt/flip behavior
- Lower computational cost
- Works perfectly for this game style

**How it works:**
1. Car has two independent wheels (front & rear)
2. Each wheel has spring + damper properties
3. Wheels bounce on terrain independently
4. Car angle = angle between wheels
5. Chassis position = average of wheel positions
6. Force applied to rear wheel (drive force)

### Terrain Generation

**Segment-based procedural system:**
- Generate terrain in chunks (30-100 segments ahead)
- Each segment is a random type:
  - Flat (safe driving)
  - Uphill (requires acceleration, slow)
  - Downhill (risky, can lose fuel)
  - Steep uphill (hard to climb)
  - Steep downhill (flip risk)

**Difficulty scaling:**
- Difficulty = 1 + (distance / 100)
- Hills get steeper as difficulty increases
- Terrain roughness increases
- Hill frequency increases
- Steeper segments more likely

### Fuel System

- Starts at 100%
- Decreases only while accelerating
- Burn rate: 0.1% per frame when accelerating
- Game over if fuel = 0 and car not moving
- Creates strategic acceleration decisions

### Flip Detection

- Car angle tracked continuously
- Game over if |angle| > 70° (threshold = 1.2 rad)
- Natural consequence of 2-wheel physics
- Players learn to balance acceleration/braking

---

## Implementation Details

### Wheel Suspension Physics

```
Each frame:

1. Calculate wheel ground penetration:
   depth = (wheel_y - radius) - terrain_y_at(wheel_x)

2. Apply spring force:
   velocity -= depth * spring_constant

3. Apply damping:
   velocity *= damping

4. Apply gravity:
   velocity += gravity

5. Update position:
   y += velocity

6. Collision response (bounce):
   if y < ground_y:
       y = ground_y
       velocity = -velocity * bounce_energy_loss
```

### Force Application

**Acceleration:**
- Applied to rear wheel only
- Magnitude: 0.35 pixels/frame when key pressed
- Burns fuel at 0.1% per frame

**Braking:**
- Multiplies velocity by 0.85 per frame
- No fuel cost

**Friction:**
- On ground: vx *= 0.93 per frame
- In air: vx *= 0.98 per frame
- Different values = different feel

### Camera System

```
camera_x = max(0, car_x - 200)

This keeps car 200 pixels from left edge,
allowing view ahead while showing previous terrain.
```

### Terrain Interpolation

```
For any world position x:

for each segment (x1,y1) to (x2,y2):
    if x >= x1 and x <= x2:
        t = (x - x1) / (x2 - x1)
        height = y1 + (y2 - y1) * t
        return height
```

Linear interpolation ensures smooth collision detection.

---

## Customization Points

### Game Feel (Easiest to Change)

All in `physics.py`:

```python
# How heavy the car feels
GRAVITY = 0.5  # Higher = heavier, falls faster

# How responsive acceleration is
# In vehicle.py line 115:
self.vx += 0.35  # Increase = snappier

# How easily car flips
FLIP_ANGLE_THRESHOLD = 1.2  # Lower = easier to flip

# Wheel bounciness
DAMPING = 0.7  # Lower = bouncier
SPRING_CONSTANT = 0.4  # Higher = stiffer
```

### Terrain Difficulty

In `terrain.py`:

```python
# Steeper hills
elif segment_type == 'steep_uphill':
    rise = 150  # Was 70

# More frequent hard segments
segment_type = random.choice([
    'flat', 'flat',  # Fewer flats
    'uphill', 'downhill',
    'steep_uphill', 'steep_uphill',  # More steep
    'steep_downhill'
])

# Terrain roughness
y += random.uniform(-3, 3)  # Higher range = rougher
```

### Visual Customization

In `vehicle.py`:

```python
# Car color
arcade.draw_rectangle_filled(..., arcade.color.BLUE)

# Wheel size
WHEEL_RADIUS = 8  # In physics.py

# Car dimensions
CAR_WIDTH = 50
CAR_HEIGHT = 20
```

### Audio (Not Included, Easy to Add)

```python
# In main.py setup():
self.engine_sound = arcade.load_sound("engine.wav")

# In vehicle.py, when accelerating:
arcade.play_sound(self.engine_sound)
```

---

## Getting Started

### 1. Installation

```bash
# Create folder
mkdir hill_climb_racer
cd hill_climb_racer

# Create virtual environment
python -m venv venv
source venv/bin/activate  # Mac/Linux
# or
venv\Scripts\activate     # Windows

# Install dependencies
pip install -r requirements.txt
```

### 2. Run Game

```bash
python main.py
```

### 3. Tweak & Play

- Open `physics.py`
- Change constants
- Rerun `python main.py`
- Iterate

### 4. Build Executable

```bash
pip install pyinstaller
pyinstaller --onefile main.py
# Creates dist/main.exe (Windows) or dist/main.app (Mac)
```

### 5. Share

Upload `dist/main.exe` to itch.io, or share directly.

---

## Extension Ideas (Priority Order)

### Easy (1-2 hours each)
- [ ] Sound effects (engine, crash, fuel pickup)
- [ ] Fuel pickups scattered on terrain
- [ ] Score/high score system
- [ ] Visual effects (dust clouds, particle trails)
- [ ] Multiple vehicle types (light/heavy, different physics)

### Medium (3-5 hours each)
- [ ] Obstacles (rocks, logs, ramps)
- [ ] Different surface types (ice, mud, gravel)
- [ ] Power-ups (boost, shield, fuel)
- [ ] Day/night cycle
- [ ] Weather effects (rain, wind)

### Hard (6+ hours each)
- [ ] Multiplayer split-screen
- [ ] Track editor
- [ ] Replay system
- [ ] Web version (using web framework)
- [ ] Mobile controls (touch, tilt)

---

## Performance Benchmarks

On typical laptop:
- 60 FPS with 400+ terrain points
- Smooth with camera follow
- Terrain cleanup keeps memory stable

If you lag:
- Reduce terrain segment count
- Disable terrain cleanup
- Lower screen resolution
- Reduce draw call complexity

---

## Common Mistakes to Avoid

1. **Forgetting to activate venv** → Use venv\Scripts\activate on Windows
2. **Physics constants all bundled in main.py** → Use physics.py, it's the point
3. **Rendering inside physics updates** → Separate logic from drawing
4. **Not checking on_ground before friction** → Affects falling behavior
5. **Terrain generation only on demand** → Pre-generate ahead (done in this code)

---

## Testing Checklist

- [ ] Car accelerates and brakes smoothly
- [ ] Car flips at steep angles
- [ ] Terrain generates infinitely
- [ ] Camera follows without stuttering
- [ ] Fuel depletes only when accelerating
- [ ] Game restarts properly
- [ ] Executable builds and runs standalone

---

## Files Breakdown

### physics.py (19 lines)
```
- Constants: GRAVITY, FRICTION, AIR_RESISTANCE, MAX_SPEED
- Suspension: SPRING_CONSTANT, DAMPING, BOUNCE_ENERGY_LOSS
- Vehicle: WHEEL_RADIUS, CAR_WIDTH, CAR_HEIGHT, WHEELBASE
- Game: FLIP_ANGLE_THRESHOLD, FUEL_MAX, FUEL_BURN_RATE
- Utility: clamp() function
```

Every tunable parameter in one place.

### terrain.py (150 lines)
```
- Terrain class
- __init__: Create starting terrain
- generate(): Create procedural segments
- extend(): Generate more terrain ahead
- get_height_at(x): Query ground height
- get_slope_at(x): Query terrain angle
- cleanup_old_terrain(): Remove memory behind camera
```

Pure generation & query logic, no physics.

### vehicle.py (200 lines)
```
- Vehicle class
- __init__: Initialize car state
- update_suspension(): Physics calculation
- update_angle(): Calculate rotation from wheels
- update_position(): Center from wheel positions
- apply_forces(): Acceleration, braking, friction
- move(): Update wheel positions
- check_death(): Flip, fuel, fall checks
- draw(): Render on screen
- update(): Full cycle
- reset(): Restart
```

All car logic, no world knowledge needed.

### main.py (250 lines)
```
- HillClimbGame class extends arcade.Window
- setup(): Initialize/reset game
- update(): Game tick (vehicle, camera, terrain, UI)
- on_draw(): Render game (terrain, vehicle, HUD, overlay)
- _draw_terrain(): Terrain rendering
- _draw_hud(): HUD text
- _draw_gameover(): Game over screen
- on_key_press/release: Input handling
- main(): Entry point
```

Game loop, input, camera, world management.

---

## Summary

**What You Get:**
- Fully playable Hill Climb Racer in ~620 lines of Python
- 2-wheel suspension physics (realistic feeling)
- Infinite procedurally-generated terrain
- Increasing difficulty scaling
- Clean, modular code
- Easy to customize and extend

**What You Can Do:**
- Run immediately: `pip install -r requirements.txt && python main.py`
- Ship as executable: `pyinstaller --onefile main.py`
- Add features: Documented extension points throughout
- Share: Upload to itch.io or anywhere

**Time Investment:**
- Setup: 5 minutes
- First play: 10 minutes
- Customization: 30+ minutes (depending on ambition)
- Shipping: 15 minutes

**Next Steps:**
1. Install dependencies
2. Run `python main.py`
3. Play for 5 minutes
4. Change one constant in `physics.py`
5. Watch the game feel different
6. Keep tweaking until it feels right
7. Add features from extension list
8. Build executable
9. Share with friends

Enjoy! 🏁
