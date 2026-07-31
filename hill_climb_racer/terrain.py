"""Terrain generation and collision detection"""
import random
from physics import FLIP_ANGLE_THRESHOLD

class Terrain:
    def __init__(self, start_x=0, screen_height=400):
        self.points = []
        self.screen_height = screen_height
        self.terrain_base_y = screen_height - 100
        self.generate(start_x, 100)
    
    def generate(self, start_x, segment_count):
        """Procedurally generate terrain segments"""
        import math
        x = start_x
        y = self.terrain_base_y
        
        self.points = [(x, y)]
        
        for _ in range(segment_count):
            segment_type = random.choice([
                'flat', 'flat', 'flat',  # More flats
                'uphill', 'downhill',
                'steep_uphill', 'steep_downhill'
            ])
            
            if segment_type == 'flat':
                segment_length = 80
                rise = 0
                steps = 40
            elif segment_type == 'uphill':
                segment_length = 70
                rise = 50
                steps = 40
            elif segment_type == 'downhill':
                segment_length = 70
                rise = -50
                steps = 40
            elif segment_type == 'steep_uphill':
                segment_length = 60
                rise = 80
                steps = 30
            else:  # steep_downhill
                segment_length = 60
                rise = -80
                steps = 30
            
            dx = segment_length / steps
            start_y = y
            target_y = max(50, min(self.screen_height - 30, y + rise))
            
            for step in range(1, steps + 1):
                x += dx
                progress = step / steps
                smooth_progress = (1 - math.cos(progress * math.pi)) / 2
                y = start_y + (target_y - start_y) * smooth_progress
                self.points.append((x, y))
    
    def get_height_at(self, world_x):
        """Linear interpolation to get ground height at x position"""
        if not self.points:
            return self.terrain_base_y
        
        for i in range(len(self.points) - 1):
            x1, y1 = self.points[i]
            x2, y2 = self.points[i + 1]
            
            if world_x >= x1 and world_x <= x2:
                # Linear interpolation
                t = (world_x - x1) / max(1, (x2 - x1))
                return y1 + (y2 - y1) * t
        
        # Default if out of range
        return self.terrain_base_y
    
    def get_slope_at(self, world_x):
        """Get terrain slope (rise/run) at x position"""
        for i in range(len(self.points) - 1):
            x1, y1 = self.points[i]
            x2, y2 = self.points[i + 1]
            
            if world_x >= x1 and world_x <= x2:
                return (y2 - y1) / max(1, (x2 - x1))
        
        return 0
    
    def extend(self, additional_segments=30):
        """Generate more terrain ahead"""
        import math
        if self.points:
            last_x = self.points[-1][0]
            new_points = []
            
            x = last_x
            y = self.points[-1][1]
            
            for _ in range(additional_segments):
                segment_type = random.choice([
                    'flat', 'flat', 'flat',
                    'uphill', 'downhill',
                    'steep_uphill', 'steep_downhill'
                ])
                
                if segment_type == 'flat':
                    segment_length, rise, steps = 80, 0, 40
                elif segment_type == 'uphill':
                    segment_length, rise, steps = 70, 50, 40
                elif segment_type == 'downhill':
                    segment_length, rise, steps = 70, -50, 40
                elif segment_type == 'steep_uphill':
                    segment_length, rise, steps = 60, 80, 30
                else:
                    segment_length, rise, steps = 60, -80, 30
                
                dx = segment_length / steps
                start_y = y
                target_y = max(50, min(self.screen_height - 30, y + rise))
                
                for step in range(1, steps + 1):
                    x += dx
                    progress = step / steps
                    smooth_progress = (1 - math.cos(progress * math.pi)) / 2
                    y = start_y + (target_y - start_y) * smooth_progress
                    new_points.append((x, y))
            
            self.points.extend(new_points)
    
    def cleanup_old_terrain(self, camera_x, margin=200):
        """Remove terrain far behind camera to save memory"""
        if len(self.points) > 400:
            # Keep only terrain ahead
            self.points = [p for p in self.points if p[0] > camera_x - margin]
