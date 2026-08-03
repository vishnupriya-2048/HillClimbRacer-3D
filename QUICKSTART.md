# Quick Start - Hill Climb Racer

## 30-Second Setup

1. **Create folder**
   ```bash
   mkdir hill_climb_racer
   cd hill_climb_racer
   ```

2. **Copy these 5 files into folder:**
   - `main.py`
   - `vehicle.py`
   - `terrain.py`
   - `physics.py`
   - `requirements.txt`

3. **Install & run**
   ```bash
   pip install -r requirements.txt
   python main.py
   ```

✅ Done! Game is running.

---

## What You Just Got

- **Fully playable Hill Climb Racer** with:
  - Realistic 2-wheel suspension physics
  - Procedurally-generated infinite terrain
  - Increasing difficulty as you progress
  - Fuel system
  - Flip detection

- **Clean, modular Python code:**
  - `main.py` = Game loop & UI
  - `vehicle.py` = Car physics & rendering
  - `terrain.py` = Terrain generation
  - `physics.py` = Constants (easy to tweak)

---

## Customize in 30 Seconds

### Make it easier to climb
Edit `physics.py`, change:
```python
GRAVITY = 0.3  # Was 0.5
```

### Make it easier to flip
Edit `physics.py`, change:
```python
FLIP_ANGLE_THRESHOLD = 0.8  # Was 1.2
```

### Make terrain steeper
Edit `terrain.py`, find line with `rise = 70`, change to:
```python
rise = 150
```

### Change car color
Edit `vehicle.py:165`, which defines the body colour as an RGB tuple:
```python
ORANGE = (255, 165, 0)   # change to (0, 0, 255) for blue
```

### Make game faster/slower
Edit `vehicle.py`, find line with `self.vx += 0.35`, change to:
```python
self.vx += 0.5  # Faster
# or
self.vx += 0.2  # Slower
```

---

## Next Steps

1. **Play it** - Try different physics settings
2. **Share it** - Use PyInstaller: `pip install pyinstaller && pyinstaller --onefile main.py`
3. **Extend it** - Add sounds, pickups, new vehicle types (see README.md)

---

## File Sizes & Dependencies

| File | Size | Purpose |
|------|------|---------|
| `main.py` | ~250 lines | Game loop |
| `vehicle.py` | ~200 lines | Car physics |
| `terrain.py` | ~150 lines | Terrain generation |
| `physics.py` | ~20 lines | Constants |
| **Total** | **~620 lines** | Complete working game |

**pygame** is the only runtime dependency (handles all rendering/input). `requirements.txt`
also pins Pillow and PyInstaller, which are for image support and packaging, not for running
the game.

---

## Control Cheat Sheet

| Key | Action |
|-----|--------|
| **→** | Gas |
| **←** | Brake |
| **SPACE** | Restart (after game over) |
| **Q** | Quit |

---

## What To Tweak First

1. **Vehicle feel**: Adjust acceleration in `vehicle.py` line ~115
2. **Terrain difficulty**: Adjust hill steepness in `terrain.py` line ~40-50
3. **Game difficulty curve**: Adjust in `main.py` line ~80
4. **Physics**: All constants in `physics.py` — just change numbers

**Pro tip**: Open `physics.py` first. Every game-feel constant is there at the top.

---

Questions? Check README.md for full documentation.
