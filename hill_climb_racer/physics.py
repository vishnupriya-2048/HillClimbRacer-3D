"""Physics simulation constants and utilities"""
import math

# World physics
GRAVITY = 0.2
FRICTION = 0.93
AIR_RESISTANCE = 0.98
MAX_SPEED = 14
MIN_SPEED = -4

# Vehicle properties
WHEEL_RADIUS = 8
CAR_WIDTH = 50
CAR_HEIGHT = 20
WHEELBASE = 40

# Wheel suspension
SPRING_CONSTANT = 0.3
DAMPING = 0.7
BOUNCE_ENERGY_LOSS = 0.4

# Game thresholds
FLIP_ANGLE_THRESHOLD = math.pi / 2# 90 degrees - relative to terrain
FUEL_BURN_RATE = 0.27  # Increased from 0.1 - fuel depletes 2.5x faster
FUEL_MAX = 100

def clamp(value, min_val, max_val):
    """Clamp value between min and max"""
    return max(min_val, min(max_val, value))
