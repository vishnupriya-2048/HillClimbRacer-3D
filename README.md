# Hill Climb Racer - Complete Python Game

A procedurally-generated hill climbing racing game built with Python and **pygame**.

> There is also a 3D rewrite in progress under `hill_climb_racer_3d/` (TypeScript +
> Three.js). See `CLAUDE.md` for both stacks.

## Project Structure

```
hill_climb_racer/
├── main.py              # Game loop and main UI
├── vehicle.py           # Car physics and rendering
├── terrain.py           # Terrain generation and collision
├── physics.py           # Constants and physics utilities
├── requirements.txt     # Python dependencies
└── README.md           # This file
```

## Installation & Setup

### 1. Clone or create project folder
```bash
mkdir hill_climb_racer
cd hill_climb_racer
```

### 2. Create virtual environment (recommended)
```bash
python -m venv venv

# Activate it
# On Windows:
venv\Scripts\activate
# On Mac/Linux:
source venv/bin/activate
```

### 3. Install dependencies
```bash
pip install -r requirements.txt
```

## Running the Game

```bash
python main.py
```

### Controls
- **→ Arrow Right** or **Gas Button**: Accelerate
- **← Arrow Left** or **Brake Button**: Brake
- **SPACE**: Restart after game over
- **Q**: Quit

## Game Rules

- **Objective**: Drive as far as possible without flipping
- **Fuel**: Limited supply that depletes while accelerating
- **Difficulty**: Increases with distance (hills get steeper & more frequent)
- **Game Over Conditions**:
  - Flip the car (> 70° angle)
  - Run out of fuel while stopped
  - Fall off the map

## Customization Guide

### Adjust Physics

Edit `physics.py`:

```python
# Make car more responsive
GRAVITY = 0.5  # Lower = floatier, Higher = heavier

# Change acceleration/braking
# In vehicle.py, line ~115:
self.vx += 0.35  # Increase for faster acceleration

# Make it easier/harder to flip
FLIP_ANGLE_THRESHOLD = 1.2  # Lower = easier to flip (in radians)

# Adjust wheel suspension stiffness
SPRING_CONSTANT = 0.4  # Higher = stiffer suspension
DAMPING = 0.7         # Higher = less bouncy

# Speed limits
MAX_SPEED = 14
MIN_SPEED = -4
```

### Adjust Terrain

Edit `terrain.py`:

```python
# Make hills steeper
elif segment_type == 'steep_uphill':
    rise = 120  # Was 70, increase for steeper

# Make terrain rougher/smoother
y += random.uniform(-5, 5)  # Increase range for rougher terrain

# Change hill frequency in segment_type choices:
segment_type = random.choice([
    'flat', 'flat', 'flat', 'flat',  # Add more 'flat' for flatter terrain
    'uphill', 'downhill',
    'steep_uphill', 'steep_downhill'
])
```

### Change Vehicle Appearance

Edit `vehicle.py` in `draw()` method:

```python
# The car is drawn onto its own Surface, then rotated.
# Change car body colour (ORANGE -> BLUE):
pygame.draw.rect(car_surface, BLUE, (0, 0, CAR_WIDTH, CAR_HEIGHT))

# Change the outline colour / thickness (the trailing 3 is the border width):
pygame.draw.rect(car_surface, RED, (0, 0, CAR_WIDTH, CAR_HEIGHT), 3)

# Change the window colour:
pygame.draw.rect(
    car_surface, LIGHT_BLUE,
    (CAR_WIDTH // 2 - 8, CAR_HEIGHT // 2 - 6, 16, 12)
)
```

### Adjust Difficulty Curve

Edit `main.py` in `update()` method:

```python
# Slower difficulty increase:
self.difficulty = 1.0 + (self.distance / 200)  # Was /100

# This means terrain gets harder more slowly
```

### Change Game Window Size

Edit `main.py`:

```python
SCREEN_WIDTH = 1000   # Wider view
SCREEN_HEIGHT = 600   # Taller view
```

Then adjust terrain and vehicle constants in `physics.py` accordingly.

## Building as Executable

Create a standalone `.exe` (Windows) or `.app` (Mac):

### 1. Install PyInstaller
```bash
pip install pyinstaller
```

### 2. Create executable
```bash
pyinstaller --onefile --windowed --icon=icon.ico main.py
```

Creates `dist/main.exe` (or `.app` on Mac)

### 3. Optional: Add icon
Place `icon.ico` in project folder before running PyInstaller command above.

## Sharing Your Game

### itch.io (free hosting)

1. Build executable: `pyinstaller --onefile main.py`
2. Create zip: `dist/main.zip`
3. Go to [itch.io](https://itch.io), create account
4. Create new game, upload zip, set as "Downloadable"
5. Share link

## Performance Tips

- If game lags, reduce terrain segment count in `setup()`:
  ```python
  self.terrain = Terrain(start_x=0, screen_height=SCREEN_HEIGHT)
  # Modify in terrain.py: reduce segment_count parameter
  ```

- Disable terrain cleanup to use more memory but reduce hitches:
  ```python
  # In main.py, comment out:
  # self.terrain.cleanup_old_terrain(self.camera_x)
  ```

## Adding Features

### Add sound effects

```python
# In main.py
import pygame

# Initialise the mixer alongside pygame.init():
pygame.mixer.init()

# Load sound in __init__():
self.accelerate_sound = pygame.mixer.Sound("accelerate.wav")

# Play when accelerating:
self.accelerate_sound.play()
```

### Add fuel pickups

```python
# In terrain.py, add to generate():
if random.random() < 0.1:  # 10% chance
    fuel_pickup = {"x": x, "y": y - 40, "collected": False}
    self.pickups.append(fuel_pickup)

# In main.py, check collisions:
if abs(vehicle.x - pickup["x"]) < 40:
    vehicle.fuel = min(100, vehicle.fuel + 30)
```

### Add multiple vehicles

```python
# In main.py, create vehicle selection at start:
self.vehicle_type = 'balanced'  # or 'heavy', 'light'

# In vehicle.py, adjust properties per type:
if self.vehicle_type == 'heavy':
    self.vx *= 0.8  # Slower
    self.spring_constant = 0.6  # Stiffer
```

## Troubleshooting

### "ModuleNotFoundError: No module named 'pygame'"
```bash
pip install -r requirements.txt
```

### Game runs slowly
- Reduce `additional_segments` in main.py `update()`
- Lower `SCREEN_WIDTH` / `SCREEN_HEIGHT`
- Disable terrain cleanup (see Performance Tips)

### Car feels unresponsive
- Increase `self.vx += 0.35` in vehicle.py
- Decrease `DAMPING` in physics.py

### Car flips too easily
- Increase `FLIP_ANGLE_THRESHOLD` in physics.py
- Lower `GRAVITY` in physics.py

## License

Free to use and modify. Have fun!
