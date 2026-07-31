"""Vehicle physics simulation"""
import math
import pygame
from physics import (
    GRAVITY, FRICTION, AIR_RESISTANCE, MAX_SPEED, MIN_SPEED,
    WHEEL_RADIUS, CAR_WIDTH, CAR_HEIGHT, WHEELBASE,
    SPRING_CONSTANT, DAMPING, BOUNCE_ENERGY_LOSS,
    FLIP_ANGLE_THRESHOLD, FUEL_BURN_RATE, clamp
)

class Vehicle:
    def __init__(self, x, y):
        self.x = x
        self.y = y
        self.vx = 0  # Horizontal velocity
        self.vy = 0  # Vertical velocity (for falling)
        self.angle = 0  # Rotation in radians
        
        # Wheel positions (2-wheel suspension model)
        self.front_wheel_x = x + WHEELBASE / 2
        self.front_wheel_y = y
        self.front_wheel_vy = 0
        
        self.rear_wheel_x = x - WHEELBASE / 2
        self.rear_wheel_y = y
        self.rear_wheel_vy = 0
        
        self.fuel = 100
        self.is_dead = False
        self.death_reason = ""
    
    def update_suspension(self, terrain):
        """Update wheel suspension physics"""
        def update_wheel(wheel_x, wheel_y, wheel_vy):
            ground_y = terrain.get_height_at(wheel_x)
            
            # Spring force (wheel sinking into ground)
            depth = wheel_y - (ground_y + WHEEL_RADIUS)
            if depth > 0:  # Wheel is below ground
                wheel_vy -= depth * SPRING_CONSTANT
                wheel_vy *= DAMPING
            
            # Gravity
            wheel_vy += GRAVITY
            wheel_y += wheel_vy
            
            # Collision with ground (bounce)
            ground_y = terrain.get_height_at(wheel_x)
            if wheel_y > ground_y + WHEEL_RADIUS:
                wheel_y = ground_y + WHEEL_RADIUS
                wheel_vy = -wheel_vy * BOUNCE_ENERGY_LOSS if wheel_vy > 0 else 0
            
            return wheel_y, wheel_vy
        
        # Update both wheels
        self.front_wheel_y, self.front_wheel_vy = update_wheel(
            self.front_wheel_x, self.front_wheel_y, self.front_wheel_vy
        )
        self.rear_wheel_y, self.rear_wheel_vy = update_wheel(
            self.rear_wheel_x, self.rear_wheel_y, self.rear_wheel_vy
        )
    
    def update_angle(self):
        """Calculate car angle from wheel positions"""
        dy = self.front_wheel_y - self.rear_wheel_y
        dx = self.front_wheel_x - self.rear_wheel_x
        self.angle = math.atan2(dy, dx)
    
    def update_position(self):
        """Update car center position from wheel positions"""
        self.x = (self.front_wheel_x + self.rear_wheel_x) / 2
        self.y = (self.front_wheel_y + self.rear_wheel_y) / 2 - CAR_HEIGHT / 2
    
    def apply_forces(self, terrain, accelerating, braking):
        """Apply drive and brake forces"""
        if accelerating and self.fuel > 0:
            self.vx += 0.35
            self.fuel -= FUEL_BURN_RATE
            self.fuel = max(0, self.fuel)
        
        if braking and self.fuel > 0:
            self.vx -= 0.35
            self.fuel -= FUEL_BURN_RATE
            self.fuel = max(0, self.fuel)
        
        # Gravity on slope
        terrain_slope = terrain.get_slope_at(self.x)
        terrain_angle = math.atan(terrain_slope)
        gravity_force = math.sin(terrain_angle) * GRAVITY
        self.vx += gravity_force
        
        # Check if on ground for friction
        rear_ground = terrain.get_height_at(self.rear_wheel_x)
        front_ground = terrain.get_height_at(self.front_wheel_x)
        on_ground = (
            abs(self.rear_wheel_y - rear_ground) < WHEEL_RADIUS + 3 or
            abs(self.front_wheel_y - front_ground) < WHEEL_RADIUS + 3
        )
        
        # Apply friction/air resistance
        friction = FRICTION if on_ground else AIR_RESISTANCE
        self.vx *= friction
        
        # Stop if moving too slow
        if abs(self.vx) < 0.05:
            self.vx = 0
        
        # Speed cap
        self.vx = clamp(self.vx, MIN_SPEED, MAX_SPEED)
    
    def move(self, terrain):
        """Move wheels based on velocity"""
        self.front_wheel_x += self.vx
        self.rear_wheel_x += self.vx
    
    def check_death(self, terrain):
        """Check if car has crashed"""
        # Get terrain slope at car position
        terrain_slope = terrain.get_slope_at(self.x)
        terrain_angle = math.atan(terrain_slope)
        
        # Car angle relative to terrain (not world)
        relative_angle = self.angle - terrain_angle
        
        # Normalize to -pi to pi
        while relative_angle > math.pi:
            relative_angle -= 2 * math.pi
        while relative_angle < -math.pi:
            relative_angle += 2 * math.pi
        
        # Check if flipped (more than 90 degrees from terrain)
        if abs(relative_angle) > FLIP_ANGLE_THRESHOLD:
            self.is_dead = True
            self.death_reason = "You flipped!"
            return
        
        if self.fuel <= 0 and abs(self.vx) < 0.1:
            self.is_dead = True
            self.death_reason = "Out of fuel!"
            return
        
        if self.y > 500:  # Off bottom of screen
            self.is_dead = True
            self.death_reason = "Fell off!"
            return
    
    def update(self, terrain, accelerating, braking):
        """Full update cycle"""
        if self.is_dead:
            return
        
        self.update_suspension(terrain)
        self.update_angle()
        self.update_position()
        self.apply_forces(terrain, accelerating, braking)
        self.move(terrain)
        self.check_death(terrain)
    
    def draw(self, screen, camera_x):
        """Draw car on screen"""
        screen_x = int(self.x - camera_x)
        screen_y = int(self.y)
        
        # Colors
        ORANGE = (255, 165, 0)
        RED = (255, 0, 0)
        BLACK = (0, 0, 0)
        DARK_GRAY = (64, 64, 64)
        LIGHT_BLUE = (150, 200, 255)
        
        # Car body - rotate around center
        rotated_angle = -math.degrees(self.angle)
        car_surface = pygame.Surface((CAR_WIDTH, CAR_HEIGHT), pygame.SRCALPHA)
        pygame.draw.rect(car_surface, ORANGE, (0, 0, CAR_WIDTH, CAR_HEIGHT))
        pygame.draw.rect(car_surface, RED, (0, 0, CAR_WIDTH, CAR_HEIGHT), 3)
        
        # Cabin window
        pygame.draw.rect(car_surface, LIGHT_BLUE, (CAR_WIDTH // 2 - 8, CAR_HEIGHT // 2 - 6, 16, 12))
        
        rotated_surface = pygame.transform.rotate(car_surface, rotated_angle)
        rotated_rect = rotated_surface.get_rect(center=(screen_x, screen_y))
        screen.blit(rotated_surface, rotated_rect)
        
        # Wheels
        for wheel_x, wheel_y in [
            (self.front_wheel_x, self.front_wheel_y),
            (self.rear_wheel_x, self.rear_wheel_y)
        ]:
            screen_wx = int(wheel_x - camera_x)
            screen_wy = int(wheel_y)
            pygame.draw.circle(screen, BLACK, (screen_wx, screen_wy), int(WHEEL_RADIUS))
            pygame.draw.circle(screen, DARK_GRAY, (screen_wx, screen_wy), int(WHEEL_RADIUS * 0.6), 1)
    
    def reset(self, x, y):
        """Reset car to starting position"""
        self.__init__(x, y)
