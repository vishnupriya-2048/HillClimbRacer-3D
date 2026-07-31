"""Hill Climb Racer - Main Game Loop"""
import pygame
from physics import FUEL_MAX, FUEL_BURN_RATE
from terrain import Terrain
from vehicle import Vehicle

SCREEN_WIDTH = 800
SCREEN_HEIGHT = 400
SCREEN_TITLE = "Hill Climb Racer"
FPS = 60

# Fuel pickup strategy
PICKUP_BUFFER_DISTANCE = 225  # Distance AFTER empty point to place fuel (forces acceleration)
LOG_FREQUENCY = 6  # Print logs every 6 frames (10 times per second at 60 FPS)

# Colors
SKY_BLUE = (135, 206, 235)
GREEN = (0, 128, 0)
DARK_GREEN = (0, 100, 0)
BROWN = (139, 69, 19)
BLACK = (0, 0, 0)
RED = (255, 0, 0)
WHITE = (255, 255, 255)
ORANGE = (255, 165, 0)
DARK_GRAY = (64, 64, 64)
LIGHT_GRAY = (200, 200, 200)

class HillClimbGame:
    def __init__(self):
        pygame.init()
        self.screen = pygame.display.set_mode((SCREEN_WIDTH, SCREEN_HEIGHT))
        pygame.display.set_caption(SCREEN_TITLE)
        self.clock = pygame.time.Clock()
        self.font_large = pygame.font.Font(None, 28)
        self.font_medium = pygame.font.Font(None, 14)
        self.font_small = pygame.font.Font(None, 12)
        
        # Game state
        self.game_state = 'start'  # 'start', 'playing', 'gameover'
        self.distance = 0
        self.difficulty = 1.0
        
        # Input handling
        self.keys_pressed = {
            'accelerate': False,
            'brake': False
        }
        
        # World objects
        self.terrain = None
        self.vehicle = None
        self.camera_x = 0
        self.frame_count = 0
        self.fuel_pickups = []  # List of (x, y) fuel pickup locations
        self.last_pickup_x = 0  # Track last fuel pickup to space them out
        
        self.setup()
    
    def setup(self):
        """Initialize/reset game"""
        self.terrain = Terrain(start_x=0, screen_height=SCREEN_HEIGHT)
        self.vehicle = Vehicle(x=100, y=300)
        self.camera_x = 0
        self.distance = 0
        self.difficulty = 1.0
        self.frame_count = 0
        self.game_state = 'playing'
        self.fuel_pickups = []
        self.last_pickup_x = 400
        self._generate_fuel_pickups()
    
    def update(self):
        """Game logic update"""
        if self.game_state == 'playing':
            # Update vehicle
            self.vehicle.update(
                self.terrain,
                self.keys_pressed['accelerate'],
                self.keys_pressed['brake']
            )
            
            # Update camera to follow car
            self.camera_x = max(0, self.vehicle.x - 200)
            
            # Update distance and difficulty
            self.distance = max(0, int((self.vehicle.x - 100) / 10))
            self.difficulty = 1.0 + (self.distance / 100)
            
            # Log stats periodically
            if self.frame_count % LOG_FREQUENCY == 0:
                self._log_fuel_stats()
            
            # Generate terrain ahead
            if self.terrain.points[-1][0] < self.vehicle.x + SCREEN_WIDTH:
                self.terrain.extend(additional_segments=30)
            
            # Generate fuel pickups ahead
            if self.last_pickup_x < self.vehicle.x + SCREEN_WIDTH:
                self._generate_fuel_pickups()
            
            # Check for fuel pickup collection
            self._check_fuel_collection()
            
            # Clean up old terrain to save memory
            self.terrain.cleanup_old_terrain(self.camera_x)
            
            # Clean up old fuel pickups
            self.fuel_pickups = [(x, y) for x, y in self.fuel_pickups if x > self.camera_x - 100]
            
            # Check if vehicle crashed
            if self.vehicle.is_dead:
                self.game_state = 'gameover'
            
            self.frame_count += 1
    
    def draw(self):
        """Render game"""
        self.screen.fill(SKY_BLUE)
        
        # Draw terrain
        self._draw_terrain()
        
        # Draw fuel pickups
        self._draw_fuel_pickups()
        
        # Draw vehicle
        if self.game_state in ['playing', 'gameover']:
            self.vehicle.draw(self.screen, self.camera_x)
        
        # Draw HUD
        self._draw_hud()
        
        # Draw game over screen
        if self.game_state == 'gameover':
            self._draw_gameover()
        
        pygame.display.flip()
    
    def _log_fuel_stats(self):
        """Print real-time fuel and speed statistics with detailed calculations"""
        current_speed = abs(self.vehicle.vx)
        speed_kmh = current_speed * 15
        fuel = self.vehicle.fuel
        
        # ===== CALCULATION STEP 1: Frames until fuel empty =====
        # Formula: frames_until_empty = fuel% / FUEL_BURN_RATE
        frames_until_empty = fuel / FUEL_BURN_RATE if FUEL_BURN_RATE > 0 else 0
        seconds_until_empty = frames_until_empty / FPS
        
        # ===== CALCULATION STEP 2: Distance until fuel empty =====
        # Formula: distance_until_empty = frames_until_empty × current_speed
        distance_until_empty = frames_until_empty * current_speed
        
        # ===== CALCULATION STEP 3: Difficulty adjustment =====
        # Formula: adjusted_distance = distance × (1 / (1 + difficulty × 0.2))
        difficulty_factor = 1.0 / (1.0 + self.difficulty * 0.2)
        adjusted_distance_until_empty = distance_until_empty * difficulty_factor
        
        # ===== CALCULATION STEP 4: Pickup placement =====
        # Formula: pickup_x = vehicle_x + adjusted_distance + BUFFER
        pickup_placement_x = self.vehicle.x + adjusted_distance_until_empty + PICKUP_BUFFER_DISTANCE
        
        # Find the next fuel pickup ahead
        next_pickup_distance = None
        for px, py in self.fuel_pickups:
            if px > self.vehicle.x:
                next_pickup_distance = px - self.vehicle.x
                break
        
        # Format log output
        print(f"\n{'='*80}")
        print(f"SPEED: {current_speed:.2f} px/frame ({speed_kmh:.1f} km/h)")
        print(f"FUEL: {fuel:.1f}%")
        print(f"\n📊 CALCULATIONS:")
        print(f"  [1] frames_until_empty = {fuel:.1f}% / {FUEL_BURN_RATE} = {frames_until_empty:.0f} frames ({seconds_until_empty:.1f} sec)")
        print(f"  [2] distance_until_empty = {frames_until_empty:.0f} × {current_speed:.2f} = {distance_until_empty:.0f} px")
        print(f"  [3] difficulty_factor = 1.0 / (1 + {self.difficulty:.1f} × 0.2) = {difficulty_factor:.2f}")
        print(f"  [4] adjusted_distance = {distance_until_empty:.0f} × {difficulty_factor:.2f} = {adjusted_distance_until_empty:.0f} px")
        print(f"  [5] pickup_placement = {self.vehicle.x:.0f} + {adjusted_distance_until_empty:.0f} + {PICKUP_BUFFER_DISTANCE} = {pickup_placement_x:.0f} px")
        
        if next_pickup_distance is not None:
            buffer_remaining = next_pickup_distance - adjusted_distance_until_empty
            print(f"\n⛽ NEXT FUEL PICKUP:")
            print(f"  Distance away: {next_pickup_distance:.0f} px")
            print(f"  Buffer beyond empty: {buffer_remaining:.0f} px")
            if buffer_remaining < 0:
                print(f"  ⚠️  WARNING: Pickup is BEHIND empty point by {abs(buffer_remaining):.0f} px!")
            elif buffer_remaining < 300:
                print(f"  🔥 URGENT: Must accelerate NOW to reach fuel!")
        else:
            print(f"\n⛽ NEXT FUEL PICKUP: Waiting for fuel to drop to {30}%...")
        
        print(f"{'='*80}\n")
    
    def _generate_fuel_pickups(self):
        """Generate fuel pickups deterministically based on terrain contour cost.
        
        Cost is accumulated based on terrain slope. Uphill terrain adds more cost,
        flat terrain adds baseline cost, downhill adds less cost.
        Fuel is placed when accumulated cost reaches a threshold.
        """
        PICKUP_HEIGHT_OFFSET = 40
        TARGET_FUEL_COST = 800  # Cost units before placing a fuel pickup
        UPHILL_PENALTY_FACTOR = 3.0
        DOWNHILL_BONUS_FACTOR = 0.5
        DX = 10  # Step size for integration
        
        # Generate pickups ahead of the camera/vehicle up to 2 screen widths away
        target_x = self.vehicle.x + SCREEN_WIDTH * 2
        
        while self.last_pickup_x < target_x:
            current_x = self.last_pickup_x
            accumulated_cost = 0
            
            while accumulated_cost < TARGET_FUEL_COST:
                y1 = self.terrain.get_height_at(current_x)
                y2 = self.terrain.get_height_at(current_x + DX)
                slope = (y2 - y1) / DX
                
                # In Pygame, y increases downwards.
                # So y2 < y1 means uphill (negative slope).
                if slope < 0:
                    multiplier = 1.0 + (abs(slope) * UPHILL_PENALTY_FACTOR)
                else:
                    multiplier = max(0.5, 1.0 - (slope * DOWNHILL_BONUS_FACTOR))
                    
                accumulated_cost += DX * multiplier
                current_x += DX
            
            pickup_x = current_x
            pickup_y = self.terrain.get_height_at(pickup_x) - PICKUP_HEIGHT_OFFSET
            
            self.fuel_pickups.append((pickup_x, pickup_y))
            self.last_pickup_x = pickup_x
    
    def _check_fuel_collection(self):
        """Check if vehicle collects fuel pickups"""
        PICKUP_RADIUS = 15
        
        collected = []
        for i, (px, py) in enumerate(self.fuel_pickups):
            # Distance from vehicle center to pickup
            dx = self.vehicle.x - px
            dy = self.vehicle.y - py
            distance = (dx**2 + dy**2)**0.5
            
            # Make the collision detection much more forgiving (especially for steep hills)
            if distance < 65:  
                collected.append(i)
                # Add fuel (capped at max)
                self.vehicle.fuel = min(100, self.vehicle.fuel + 30)
        
        # Remove collected pickups (in reverse to maintain indices)
        for i in reversed(collected):
            self.fuel_pickups.pop(i)
    
    def _draw_fuel_pickups(self):
        """Draw fuel pickup indicators"""
        PICKUP_RADIUS = 10
        YELLOW = (255, 255, 0)
        
        for px, py in self.fuel_pickups:
            screen_x = int(px - self.camera_x)
            screen_y = int(py)
            
            # Only draw if visible on screen
            if -20 < screen_x < SCREEN_WIDTH + 20:
                # Draw fuel pickup as a circle
                pygame.draw.circle(self.screen, YELLOW, (screen_x, screen_y), PICKUP_RADIUS)
                # Add outline
                pygame.draw.circle(self.screen, ORANGE, (screen_x, screen_y), PICKUP_RADIUS, 2)
    
    def _draw_terrain(self):
        """Draw terrain geometry"""
        # Draw terrain as a filled polygon
        terrain_points = []
        for x, y in self.terrain.points:
            screen_x = int(x - self.camera_x)
            screen_y = int(y)
            if -50 < screen_x < SCREEN_WIDTH + 50:
                terrain_points.append((screen_x, screen_y))
        
        # Add bottom corners to close the polygon
        if terrain_points:
            polygon_points = terrain_points.copy()
            # Add bottom right
            polygon_points.append((SCREEN_WIDTH, SCREEN_HEIGHT))
            # Add bottom left
            polygon_points.append((-50, SCREEN_HEIGHT))
            
            # Draw filled polygon
            if len(polygon_points) > 2:
                try:
                    pygame.draw.polygon(self.screen, DARK_GREEN, polygon_points)
                except:
                    pass  # Fallback if polygon fails
        
        # Draw terrain line for visibility
        if len(terrain_points) >= 2:
            for i in range(len(terrain_points) - 1):
                try:
                    pygame.draw.line(self.screen, GREEN, terrain_points[i], terrain_points[i + 1], 2)
                except:
                    pass
    
    def _draw_hud(self):
        """Draw heads-up display"""
        hud_y = SCREEN_HEIGHT - 30
        hud_color = BLACK
        
        # Distance
        text = self.font_medium.render(f"Distance: {self.distance} m", True, hud_color)
        self.screen.blit(text, (10, hud_y))
        
        # Speed
        speed_kmh = int(abs(self.vehicle.vx) * 15)
        text = self.font_medium.render(f"Speed: {speed_kmh} km/h", True, hud_color)
        self.screen.blit(text, (200, hud_y))
        
        # Fuel with time-to-empty estimate
        fuel_percent = int(self.vehicle.fuel)
        fuel_color = RED if fuel_percent < 20 else hud_color
        
        # Calculate frames until empty (if continuously accelerating)
        current_speed = abs(self.vehicle.vx)
        if FUEL_BURN_RATE > 0 and current_speed > 0.5:
            frames_until_empty = fuel_percent / FUEL_BURN_RATE
            seconds_until_empty = frames_until_empty / FPS
            time_str = f" ({seconds_until_empty:.1f}s)"
        else:
            time_str = ""
        
        text = self.font_medium.render(f"Fuel: {fuel_percent}%{time_str}", True, fuel_color)
        self.screen.blit(text, (400, hud_y))
        
        # Difficulty
        text = self.font_medium.render(f"Difficulty: {self.difficulty:.1f}", True, hud_color)
        self.screen.blit(text, (570, hud_y))
        
        # Controls hint
        text = self.font_small.render("← Brake | Gas →", True, DARK_GRAY)
        self.screen.blit(text, (SCREEN_WIDTH // 2 - 60, 10))
    
    def _draw_gameover(self):
        """Draw game over overlay"""
        # Semi-transparent dark overlay
        overlay = pygame.Surface((SCREEN_WIDTH, SCREEN_HEIGHT))
        overlay.set_alpha(150)
        overlay.fill(BLACK)
        self.screen.blit(overlay, (0, 0))
        
        # Game over message
        text = self.font_large.render(self.vehicle.death_reason, True, WHITE)
        text_rect = text.get_rect(center=(SCREEN_WIDTH // 2, SCREEN_HEIGHT // 2 + 60))
        self.screen.blit(text, text_rect)
        
        # Stats
        text = self.font_medium.render(
            f"Distance: {self.distance} m  |  Difficulty: {self.difficulty:.1f}",
            True, LIGHT_GRAY
        )
        text_rect = text.get_rect(center=(SCREEN_WIDTH // 2, SCREEN_HEIGHT // 2 + 10))
        self.screen.blit(text, text_rect)
        
        # Restart instruction
        text = self.font_medium.render("Press SPACE to restart", True, WHITE)
        text_rect = text.get_rect(center=(SCREEN_WIDTH // 2, SCREEN_HEIGHT // 2 - 40))
        self.screen.blit(text, text_rect)
    
    def handle_events(self):
        """Handle input events"""
        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                return False
            elif event.type == pygame.KEYDOWN:
                if event.key == pygame.K_RIGHT:
                    self.keys_pressed['accelerate'] = True
                elif event.key == pygame.K_LEFT:
                    self.keys_pressed['brake'] = True
                elif event.key == pygame.K_SPACE:
                    if self.game_state == 'gameover':
                        self.setup()
                elif event.key == pygame.K_q:
                    return False
            elif event.type == pygame.KEYUP:
                if event.key == pygame.K_RIGHT:
                    self.keys_pressed['accelerate'] = False
                elif event.key == pygame.K_LEFT:
                    self.keys_pressed['brake'] = False
        return True
    
    def run(self):
        """Main game loop"""
        running = True
        while running:
            running = self.handle_events()
            self.update()
            self.draw()
            self.clock.tick(FPS)
        
        pygame.quit()


def main():
    """Main entry point"""
    app = HillClimbGame()
    app.run()


if __name__ == '__main__':
    main()
