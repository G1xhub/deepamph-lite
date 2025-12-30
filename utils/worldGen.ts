
import { BlockType, World, Mob, NPC, Trade } from '../types';
import { WORLD_WIDTH, WORLD_HEIGHT, TILE_SIZE } from '../constants';

// Simple pseudo-random number generator with seed
class PseudoRandom {
  seed: number;
  constructor(seed: number) {
    this.seed = seed;
  }
  next() {
    this.seed = (this.seed * 9301 + 49297) % 233280;
    return this.seed / 233280;
  }
  // Helper for range
  range(min: number, max: number) {
      return min + this.next() * (max - min);
  }
}

export const generateWorld = (): World => {
  const rng = new PseudoRandom(Date.now());
  const grid: number[][] = []; // Foreground layer
  const wallGrid: number[][] = []; // Background layer

  // Initialize empty grids
  for (let y = 0; y < WORLD_HEIGHT; y++) {
    grid[y] = [];
    wallGrid[y] = [];
    for (let x = 0; x < WORLD_WIDTH; x++) {
      grid[y][x] = BlockType.AIR;
      wallGrid[y][x] = BlockType.AIR;
    }
  }

  // 1. Terrain Heightmap (Surface)
  const surfaceLevel = Math.floor(WORLD_HEIGHT * 0.15); 
  const heights: number[] = [];
  
  // Generate initial heightmap with smaller amplitudes for smoother terrain
  for (let x = 0; x < WORLD_WIDTH; x++) {
     const noise = Math.sin(x * 0.008) * 6 + Math.sin(x * 0.003) * 8 + Math.sin(x * 0.015) * 2;
     heights[x] = surfaceLevel + Math.floor(noise);
  }
  
  // Smooth the heightmap to reduce abrupt changes (5-pass smoothing für glattere Oberfläche)
  for (let pass = 0; pass < 5; pass++) {
    const smoothed: number[] = [...heights];
    for (let x = 1; x < WORLD_WIDTH - 1; x++) {
      // Average with neighbors for smoother transitions
      smoothed[x] = Math.floor((heights[x-1] + heights[x] + heights[x+1]) / 3);
    }
    // Keep edges unchanged
    smoothed[0] = heights[0];
    smoothed[WORLD_WIDTH - 1] = heights[WORLD_WIDTH - 1];
    heights.splice(0, heights.length, ...smoothed);
  }

  // 2. Fill Blocks & Walls (Base Terrain)
  // First pass: Identify valleys and depressions for water placement
  const waterLevels: (number | null)[] = []; // null = no water, number = water level
  
  for (let x = 0; x < WORLD_WIDTH; x++) {
    const biomeRatio = x / WORLD_WIDTH;
    const isOcean = biomeRatio >= 0.30 && biomeRatio < 0.40;
    
    if (isOcean) {
      // Check if this is a valley/depression (lower than neighbors)
      const leftHeight = x > 0 ? heights[x - 1] : heights[x];
      const rightHeight = x < WORLD_WIDTH - 1 ? heights[x + 1] : heights[x];
      const currentHeight = heights[x];
      
      // Water only in depressions (at least 3 blocks lower than neighbors)
      const isDepression = currentHeight < leftHeight - 3 && currentHeight < rightHeight - 3;
      const isValley = currentHeight <= Math.min(leftHeight, rightHeight) - 2;
      
      if (isDepression || isValley) {
        // Set water level to the bottom of the depression
        waterLevels[x] = currentHeight;
      } else {
        waterLevels[x] = null; // No water on hills/mountains
      }
    } else {
      waterLevels[x] = null;
    }
  }
  
  for (let x = 0; x < WORLD_WIDTH; x++) {
    const h = heights[x];
    const waterLevel = waterLevels[x];
    // Biome determination based on X position
    const biomeRatio = x / WORLD_WIDTH;
    // Most of the world should be forest/grass
    const isDesert = biomeRatio < 0.08; // Reduced desert
    const isSnow = biomeRatio >= 0.08 && biomeRatio < 0.15; // Reduced snow
    const isJungle = biomeRatio >= 0.15 && biomeRatio < 0.30; // Reduced jungle
    const isOcean = biomeRatio >= 0.30 && biomeRatio < 0.40; // Reduced ocean
    const isNether = biomeRatio >= 0.90 && biomeRatio < 0.95; // Nether only in very specific area (5%), not on surface
    const isForest = (biomeRatio >= 0.40 && biomeRatio < 0.90) || biomeRatio >= 0.95; // Most of the world is forest/grass

    for (let y = 0; y < WORLD_HEIGHT; y++) {
      // -- Background Walls --
      if (y > h) {
        if (isDesert) wallGrid[y][x] = BlockType.SAND;
        else if (isSnow) wallGrid[y][x] = BlockType.SNOW_BLOCK;
        else if (isOcean && waterLevel !== null && y <= waterLevel + 5) wallGrid[y][x] = BlockType.SAND; // Ocean floor (sand below/around water)
        else if (isNether) wallGrid[y][x] = BlockType.HELLSTONE;
        else wallGrid[y][x] = BlockType.DIRT;
        
        if (y > h + 40) wallGrid[y][x] = BlockType.STONE; 
      }

      // -- Foreground Blocks --
      if (y < h) {
        // Air above surface
        grid[y][x] = BlockType.AIR;
      } else if (y === h) {
        // Surface level
        if (isDesert) grid[y][x] = BlockType.SAND;
        else if (isSnow) grid[y][x] = BlockType.SNOW_BLOCK;
        else if (isOcean && waterLevel !== null && y === waterLevel) {
          // Water only in valleys/depressions - flat surface (same height)
          grid[y][x] = BlockType.WATER;
        } else if (isNether) grid[y][x] = BlockType.HELLSTONE;
        else grid[y][x] = BlockType.GRASS;
      } else if (y > h && y < h + 8) { 
        // Variable dirt depth
        const dirtDepth = 5 + Math.floor(rng.next() * 7);
        // Dithering for stone transition
        const isTransition = y > h + dirtDepth - 2;
        if (isTransition && rng.next() > 0.5) grid[y][x] = BlockType.STONE;
        else {
          if (isDesert) grid[y][x] = BlockType.SAND;
          else if (isSnow) grid[y][x] = BlockType.SNOW_BLOCK;
          else if (isOcean && waterLevel !== null && y > waterLevel && y <= waterLevel + 3) {
            // Under water in depressions: only sand (no dirt in water)
            grid[y][x] = BlockType.SAND;
          } else if (isNether) grid[y][x] = BlockType.HELLSTONE;
          else grid[y][x] = BlockType.DIRT;
        }
      } else {
        if (y > WORLD_HEIGHT - 20) {
           grid[y][x] = BlockType.BEDROCK;
        } else {
           const r = rng.next();
           // Ore generation probability scales with depth
           const depth = y / WORLD_HEIGHT;
           
           // Deep Earth Generation
           if (depth > 0.5) {
               // "Deep Earth" - Tougher blocks, better ores
               if (r > 0.998 && depth > 0.9) grid[y][x] = BlockType.DIAMOND_ORE;
               else if (r > 0.996 && depth > 0.85) grid[y][x] = BlockType.PLATINUM_ORE;
               else if (r > 0.995 && depth > 0.8) grid[y][x] = BlockType.ADAMANTITE_ORE;
               else if (r > 0.99 && depth > 0.5) grid[y][x] = BlockType.MITHRIL_ORE;
               else if (r > 0.985) grid[y][x] = BlockType.GOLD_ORE;
               else if (r > 0.97) grid[y][x] = BlockType.IRON_ORE;
               else grid[y][x] = BlockType.STONE;
           } else {
               // Standard Underground
               if (r > 0.992) grid[y][x] = BlockType.GOLD_ORE;
               else if (r > 0.98 - (depth * 0.02)) grid[y][x] = BlockType.IRON_ORE;
               else if (r > 0.95 - (depth * 0.03)) grid[y][x] = BlockType.COAL_ORE;
               else grid[y][x] = BlockType.STONE;
           }
        }
      }
    }

    // 3. Generate Biome-Specific Features
    // Desert Cacti
    if (isDesert && grid[h][x] === BlockType.SAND && rng.next() > 0.98) {
      if (grid[h-1] && grid[h-1][x] === BlockType.AIR) {
        grid[h-1][x] = BlockType.CACTUS;
        if (rng.next() > 0.5 && grid[h-2]) grid[h-2][x] = BlockType.CACTUS;
      }
    }
    
    // Snow Biome - Ice patches (using existing ICE block)
    if (isSnow && grid[h][x] === BlockType.SNOW_BLOCK && rng.next() > 0.99) {
      if (grid[h-1] && grid[h-1][x] === BlockType.AIR) {
        grid[h-1][x] = BlockType.ICE; // ICE already exists in BlockType enum
      }
    }
    
    // Trees will be placed AFTER lakes to avoid conflicts (moved to section 3.6)
    
    // Ocean - Coral and Seaweed
    if (isOcean && grid[h][x] === BlockType.WATER && rng.next() > 0.995) {
      if (grid[h+1] && grid[h+1][x] === BlockType.SAND) {
        grid[h+1][x] = BlockType.CORAL;
      }
    }
    
    // Nether - Lava pools and Soul Sand
    if (isNether && grid[h][x] === BlockType.HELLSTONE && rng.next() > 0.99) {
      if (rng.next() > 0.5) {
        // Lava pool
        for (let ly = h; ly < h + 3 && ly < WORLD_HEIGHT; ly++) {
          if (grid[ly] && grid[ly][x] === BlockType.HELLSTONE) {
            grid[ly][x] = BlockType.LAVA;
          }
        }
      } else {
        // Soul Sand patch
        if (grid[h+1] && grid[h+1][x] === BlockType.HELLSTONE) {
          grid[h+1][x] = BlockType.SOUL_SAND;
        }
      }
    }
    
    // Trees will be placed AFTER lakes to avoid conflicts
    // (moved to section 3.6)
  }
  
  // 3.5. Generate Lakes and Ponds (BEFORE trees to avoid overwriting them)
  generateLakesAndPonds(grid, wallGrid, heights, rng, surfaceLevel);
  
  // 3.6. Place trees AFTER lakes to avoid conflicts
  for (let x = 0; x < WORLD_WIDTH; x++) {
    const h = heights[x];
    const biomeRatio = x / WORLD_WIDTH;
    const isForest = biomeRatio >= 0.50; // Most of the world is forest
    const isJungle = biomeRatio >= 0.15 && biomeRatio < 0.30;
    
    // Forest Trees - MEHR Bäume (niedrigere Schwelle = mehr Bäume)
    if (isForest && grid[h] && grid[h][x] === BlockType.GRASS && rng.next() > 0.70 && x > 5 && x < WORLD_WIDTH - 5) {
      let crowded = false;
      for(let k=-3; k<=3; k++) {
          if (grid[h-1] && grid[h-1][x+k] !== BlockType.AIR) crowded = true;
      }
      
      if (!crowded) {
          const typeRand = rng.next();
          let treeType: 'oak'|'pine'|'beech' = 'beech';
          if (h < surfaceLevel - 10 || typeRand > 0.7) treeType = 'pine';
          else if (typeRand > 0.4) treeType = 'oak';
          
          placeTree(grid, wallGrid, x, h, treeType);
      }
    }
    
    // Jungle Trees - MEHR Bäume (niedrigere Schwelle)
    if (isJungle && grid[h] && grid[h][x] === BlockType.GRASS && rng.next() > 0.65 && x > 5 && x < WORLD_WIDTH - 5) {
      let crowded = false;
      for(let k=-3; k<=3; k++) {
          if (grid[h-1] && grid[h-1][x+k] !== BlockType.AIR) crowded = true;
      }
      
      if (!crowded) {
          placeJungleTree(grid, wallGrid, x, h, rng);
      }
    }
  }
  
  // 4. CAVES GENERATION
  const upperCaveLimit = surfaceLevel + 15;
  const deepCaveStart = Math.floor(WORLD_HEIGHT * 0.45);

  // A. Worm Caves (Upper Underground)
  // Creates winding tunnels
  generateWormCaves(grid, rng, upperCaveLimit, deepCaveStart);

  // B. Cellular Automata (Deep Underground)
  // Creates massive open "Swiss Cheese" caverns
  generateDeepCaverns(grid, rng, deepCaveStart);

  // C. Underground Rivers
  generateUndergroundRiver(grid, rng, Math.floor((upperCaveLimit + deepCaveStart) / 2));
  
  // D. Geodes (Rare Crystal Caves)
  generateGeodes(grid, wallGrid, rng, deepCaveStart);

  // 5. Decorate Caves (Water, Flora, Structures)
  decorateCaves(grid, rng, surfaceLevel);

  // 6. Generate Mobs
  const mobs = generateMobs(grid, rng, surfaceLevel);

  // 7. Generate Dungeons
  const dungeons = generateDungeons(grid, rng, surfaceLevel);

  return {
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    tileSize: TILE_SIZE,
    layers: grid, 
    wallLayer: wallGrid,
    mobs: mobs,
    bosses: [],
    npcs: generateNPCs(grid, rng, surfaceLevel),
    crops: [],
    time: 400,
    dungeons: dungeons,
    portals: [] // No portals generated initially
  };
};

// --- GENERATION SUB-ROUTINES ---

const generateWormCaves = (grid: number[][], rng: PseudoRandom, startY: number, endY: number) => {
    const wormCount = Math.floor(WORLD_WIDTH * 0.15); // Number of tunnels
    
    for (let i = 0; i < wormCount; i++) {
        let x = Math.floor(rng.next() * WORLD_WIDTH);
        let y = Math.floor(rng.range(startY, endY));
        
        let length = Math.floor(rng.range(50, 200));
        let angle = rng.next() * Math.PI * 2;
        let radius = rng.range(2, 4);

        while(length > 0) {
            // Carve circle at x,y
            for(let cy = -radius; cy <= radius; cy++) {
                for(let cx = -radius; cx <= radius; cx++) {
                    if (cx*cx + cy*cy <= radius*radius) {
                        const wx = Math.floor(x + cx);
                        const wy = Math.floor(y + cy);
                        if (wx >= 0 && wx < WORLD_WIDTH && wy >= startY && wy < WORLD_HEIGHT - 10) {
                             if (grid[wy][wx] !== BlockType.BEDROCK) {
                                 grid[wy][wx] = BlockType.AIR;
                             }
                        }
                    }
                }
            }

            // Move worm
            x += Math.cos(angle);
            y += Math.sin(angle);
            
            // Wiggle angle
            angle += rng.range(-0.5, 0.5);
            
            // Bias downwards slightly to connect layers
            if (rng.next() > 0.7) y += 1;

            length--;
        }
    }
};

const generateDeepCaverns = (grid: number[][], rng: PseudoRandom, startY: number) => {
    // 1. Initial Noise Map
    const mapWidth = WORLD_WIDTH;
    const mapHeight = WORLD_HEIGHT - startY;
    let caveMap: number[][] = [];
    
    // Fill with noise
    for(let y=0; y<mapHeight; y++) {
        caveMap[y] = [];
        for(let x=0; x<mapWidth; x++) {
            // 48% wall, 52% air initial state
            caveMap[y][x] = rng.next() > 0.48 ? 1 : 0;
        }
    }

    // 2. Cellular Automata Smoothing (5 passes)
    // This creates large, smooth, organic shapes
    // Performance: Direktes Array-Copying statt JSON.parse(JSON.stringify())
    for(let i=0; i<5; i++) {
        // Performance: Effizientes Array-Copying
        const newMap: number[][] = [];
        for(let y=0; y<mapHeight; y++) {
            newMap[y] = [...caveMap[y]]; // Shallow copy der Zeilen
        }
        for(let y=1; y<mapHeight-1; y++) {
            for(let x=1; x<mapWidth-1; x++) {
                let neighbors = 0;
                // Check 3x3 grid
                for(let ny=y-1; ny<=y+1; ny++) {
                    for(let nx=x-1; nx<=x+1; nx++) {
                        if(nx!==x || ny!==y) neighbors += caveMap[ny][nx];
                    }
                }
                
                // Rules for "Swiss Cheese"
                if (neighbors > 4) newMap[y][x] = 1; // Solid
                else if (neighbors < 4) newMap[y][x] = 0; // Empty
            }
        }
        caveMap = newMap;
    }

    // 3. Apply to world
    for(let y=0; y<mapHeight-1; y++) {
        for(let x=0; x<mapWidth; x++) {
            if (caveMap[y][x] === 0) { // 0 = Empty Space
                const wy = startY + y;
                if (wy < WORLD_HEIGHT - 10) { // Don't break bedrock bottom
                    grid[wy][x] = BlockType.AIR;
                }
            }
        }
    }
};

const generateUndergroundRiver = (grid: number[][], rng: PseudoRandom, centerY: number) => {
    // Carves a sin-wave river
    const riverWidth = 4;
    
    for (let x = 0; x < WORLD_WIDTH; x++) {
        // Organic wave: Primary sine + secondary higher freq sine
        const offset = Math.sin(x * 0.02) * 20 + Math.sin(x * 0.05) * 5;
        const y = Math.floor(centerY + offset);
        
        // Carve tunnel
        for (let ry = -riverWidth; ry <= riverWidth; ry++) {
            const wy = y + ry;
            if (wy > 0 && wy < WORLD_HEIGHT - 10) {
                grid[wy][x] = BlockType.AIR;
                
                // Fill bottom half with water
                if (ry > 0) {
                    grid[wy][x] = BlockType.WATER;
                }
            }
        }
    }
};

const generateGeodes = (grid: number[][], wallGrid: number[][], rng: PseudoRandom, startY: number) => {
    const geodeCount = 8; // Rare
    
    for (let i = 0; i < geodeCount; i++) {
        const cx = Math.floor(rng.next() * WORLD_WIDTH);
        const cy = Math.floor(rng.range(startY + 50, WORLD_HEIGHT - 50));
        
        // Ensure we are inside solid rock
        if (grid[cy][cx] === BlockType.AIR) continue;
        
        const radius = Math.floor(rng.range(6, 12));
        
        for (let y = cy - radius; y <= cy + radius; y++) {
            for (let x = cx - radius; x <= cx + radius; x++) {
                const dist = Math.sqrt((x-cx)**2 + (y-cy)**2);
                
                if (x >= 0 && x < WORLD_WIDTH && y >= 0 && y < WORLD_HEIGHT) {
                    if (dist < radius - 2) {
                        // Hollow center
                        grid[y][x] = BlockType.AIR;
                        wallGrid[y][x] = BlockType.CRYSTAL; // Crystal background
                    } else if (dist <= radius) {
                        // Crystal Shell
                        grid[y][x] = BlockType.CRYSTAL;
                    }
                }
            }
        }
    }
};

const decorateCaves = (grid: number[][], rng: PseudoRandom, surfaceLevel: number) => {
    // Scan deeply
    for (let y = surfaceLevel + 10; y < WORLD_HEIGHT - 5; y++) {
        for (let x = 0; x < WORLD_WIDTH; x++) {
            if (grid[y][x] === BlockType.AIR) {
                const below = grid[y+1][x];
                const above = grid[y-1][x];
                
                // --- WATER POOL GENERATION ---
                // If we have a stone floor and walls on side, fill with water
                // Lower probability than before to avoid flooding map
                if (below !== BlockType.AIR && below !== BlockType.WATER) {
                    if (rng.next() > 0.985 && y > surfaceLevel + 50) {
                         fillWater(grid, x, y);
                    }
                }

                // --- FLORA & STRUCTURES ---
                
                // Floor Decorations
                if (below === BlockType.STONE && grid[y][x] === BlockType.AIR) {
                    const r = rng.next();
                    if (r > 0.9995) {
                        grid[y][x] = BlockType.CHEST; // Rare Loot
                    } else if (r > 0.999) {
                        grid[y][x] = BlockType.CANDLE; // Rare Light
                    } else if (r > 0.99) {
                        // Stalagmite - Only if headroom
                        if (grid[y-1][x] === BlockType.AIR && grid[y-2][x] === BlockType.AIR) {
                            grid[y][x] = BlockType.STALAGMITE;
                        }
                    } else if (r > 0.96) {
                        // Mushrooms (Cluster tendency)
                        // If neighbor has mushroom, higher chance
                        const neighborShroom = (grid[y][x-1] === BlockType.MUSHROOM || grid[y][x+1] === BlockType.MUSHROOM);
                        if (neighborShroom || r > 0.99) {
                            grid[y][x] = BlockType.MUSHROOM;
                        }
                    } else if (r > 0.98) {
                         // Glow Tulips (Cluster tendency)
                         const neighborTulip = (grid[y][x-1] === BlockType.GLOW_TULIP || grid[y][x+1] === BlockType.GLOW_TULIP);
                         if ((neighborTulip || r > 0.998) && y > WORLD_HEIGHT * 0.4) {
                             grid[y][x] = BlockType.GLOW_TULIP;
                         }
                    }
                }
                // Fossil in walls
                else if (grid[y][x] === BlockType.STONE) {
                     if (rng.next() > 0.998) grid[y][x] = BlockType.FOSSIL;
                }

                // Ceiling Decorations
                if (above === BlockType.STONE && grid[y][x] === BlockType.AIR) {
                    const r = rng.next();
                    if (r > 0.985) {
                        // Stalactite - Only if headroom
                        if (grid[y+1][x] === BlockType.AIR && grid[y+2][x] === BlockType.AIR) {
                            grid[y][x] = BlockType.STALACTITE;
                        }
                    } else if (r > 0.96) {
                         // Vines
                        let vineY = y;
                        let length = 1 + Math.floor(rng.next() * 5);
                        while(length > 0 && vineY < WORLD_HEIGHT && grid[vineY][x] === BlockType.AIR) {
                            grid[vineY][x] = BlockType.VINE;
                            vineY++;
                            length--;
                        }
                    }
                }
            }
        }
    }
};

const generateLakesAndPonds = (grid: number[][], wallGrid: number[][], heights: number[], rng: PseudoRandom, surfaceLevel: number) => {
    // Generate different sized water bodies - STARK REDUZIERT für glattere Oberfläche
    const lakeCount = Math.floor(WORLD_WIDTH * 0.001); // ~0.1% of world width = lakes (extrem selten)
    const pondCount = Math.floor(WORLD_WIDTH * 0.002); // ~0.2% = small ponds (sehr selten)
    
    // Generate large lakes
    for (let i = 0; i < lakeCount; i++) {
        const centerX = Math.floor(rng.next() * (WORLD_WIDTH - 40)) + 20;
        const centerY = heights[centerX];
        
        // Only create lakes in non-ocean biomes and on relatively flat terrain
        const biomeRatio = centerX / WORLD_WIDTH;
        const isOcean = biomeRatio >= 0.50 && biomeRatio < 0.70;
        const isNether = biomeRatio >= 0.70 && biomeRatio < 0.85;
        
        if (isOcean || isNether) continue; // Skip ocean and nether
        
        // Check if terrain is very flat (good for lakes) - stricter conditions
        const leftHeight = centerX > 0 ? heights[centerX - 1] : centerY;
        const rightHeight = centerX < WORLD_WIDTH - 1 ? heights[centerX + 1] : centerY;
        const heightDiff = Math.abs(leftHeight - centerY) + Math.abs(rightHeight - centerY);
        
        // Check wider area for flatness
        let maxHeightDiff = 0;
        for (let checkX = Math.max(0, centerX - 5); checkX <= Math.min(WORLD_WIDTH - 1, centerX + 5); checkX++) {
          const diff = Math.abs(heights[checkX] - centerY);
          if (diff > maxHeightDiff) maxHeightDiff = diff;
        }
        
        if (heightDiff > 4 || maxHeightDiff > 3) continue; // Too steep for a lake - much stricter
        
        // Lake size (radius)
        const lakeRadius = 8 + Math.floor(rng.next() * 12); // 8-20 blocks radius
        const lakeDepth = 2 + Math.floor(rng.next() * 4); // 2-5 blocks deep
        
        // Find the lowest point in the lake area for flat water surface
        let lowestY = centerY;
        for (let dx = -lakeRadius; dx <= lakeRadius; dx++) {
            const x = centerX + dx;
            if (x < 0 || x >= WORLD_WIDTH) continue;
            const dist = Math.abs(dx);
            if (dist <= lakeRadius) {
                const y = heights[x];
                if (y < lowestY) lowestY = y;
            }
        }
        
        const waterSurfaceY = lowestY - lakeDepth; // Flat water surface
        
        // Create the lake depression with flat water surface
        for (let dx = -lakeRadius; dx <= lakeRadius; dx++) {
            for (let dy = -lakeRadius; dy <= lakeRadius; dy++) {
                const x = centerX + dx;
                const y = centerY + dy;
                
                if (x < 0 || x >= WORLD_WIDTH) continue;
                
                // Calculate distance from center (elliptical shape)
                const dist = Math.sqrt(dx * dx * 0.8 + dy * dy * 1.2);
                if (dist > lakeRadius) continue;
                
                // Calculate depth based on distance from center
                const depthFactor = 1 - (dist / lakeRadius);
                const currentDepth = Math.floor(lakeDepth * depthFactor);
                
                // Lower the terrain to create depression
                const bottomY = y - currentDepth;
                if (bottomY < 0 || bottomY >= WORLD_HEIGHT) continue;
                
                // Set flat water surface - only if block is not a tree/structure
                if (waterSurfaceY >= 0 && waterSurfaceY < WORLD_HEIGHT && grid[waterSurfaceY] && grid[waterSurfaceY][x]) {
                    const currentBlock = grid[waterSurfaceY][x];
                    // Only overwrite terrain blocks, not trees or structures
                    if (currentBlock === BlockType.GRASS || currentBlock === BlockType.DIRT || currentBlock === BlockType.SAND || 
                        currentBlock === BlockType.STONE || currentBlock === BlockType.AIR) {
                        grid[waterSurfaceY][x] = BlockType.WATER;
                    }
                }
                
                // Set sand only at the bottom (no dirt in water) - only overwrite terrain
                const actualBottom = Math.max(bottomY, waterSurfaceY + 1);
                if (actualBottom < WORLD_HEIGHT && grid[actualBottom] && grid[actualBottom][x]) {
                    const currentBlock = grid[actualBottom][x];
                    if (currentBlock === BlockType.DIRT || currentBlock === BlockType.GRASS || currentBlock === BlockType.STONE) {
                        grid[actualBottom][x] = BlockType.SAND; // Only sand at bottom
                        wallGrid[actualBottom][x] = BlockType.SAND;
                    }
                }
                
                // Fill space between water surface and bottom with air - but preserve structures
                for (let d = waterSurfaceY + 1; d < actualBottom && d < WORLD_HEIGHT; d++) {
                    if (grid[d] && grid[d][x]) {
                        const currentBlock = grid[d][x];
                        // Only clear terrain blocks, preserve trees/structures
                        if (currentBlock === BlockType.DIRT || currentBlock === BlockType.GRASS || 
                            currentBlock === BlockType.STONE || currentBlock === BlockType.SAND) {
                            grid[d][x] = BlockType.AIR;
                        }
                    }
                }
            }
        }
    }
    
    // Generate small ponds
    for (let i = 0; i < pondCount; i++) {
        const centerX = Math.floor(rng.next() * (WORLD_WIDTH - 20)) + 10;
        const centerY = heights[centerX];
        
        // Only create ponds in non-ocean biomes
        const biomeRatio = centerX / WORLD_WIDTH;
        const isOcean = biomeRatio >= 0.50 && biomeRatio < 0.70;
        const isNether = biomeRatio >= 0.70 && biomeRatio < 0.85;
        
        if (isOcean || isNether) continue;
        
        // Pond size (smaller than lakes)
        const pondRadius = 3 + Math.floor(rng.next() * 5); // 3-7 blocks radius
        const pondDepth = 1 + Math.floor(rng.next() * 3); // 1-3 blocks deep
        
        // Find lowest point for flat water surface
        let lowestY = centerY;
        for (let dx = -pondRadius; dx <= pondRadius; dx++) {
            const x = centerX + dx;
            if (x < 0 || x >= WORLD_WIDTH) continue;
            const dist = Math.abs(dx);
            if (dist <= pondRadius) {
                const y = heights[x];
                if (y < lowestY) lowestY = y;
            }
        }
        
        const waterSurfaceY = lowestY - pondDepth; // Flat water surface
        
        // Create the pond depression with flat water surface
        for (let dx = -pondRadius; dx <= pondRadius; dx++) {
            for (let dy = -pondRadius; dy <= pondRadius; dy++) {
                const x = centerX + dx;
                const y = centerY + dy;
                
                if (x < 0 || x >= WORLD_WIDTH) continue;
                
                // Circular shape
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist > pondRadius) continue;
                
                // Calculate depth
                const depthFactor = 1 - (dist / pondRadius);
                const currentDepth = Math.max(1, Math.floor(pondDepth * depthFactor));
                
                // Lower the terrain
                const bottomY = y - currentDepth;
                if (bottomY < 0 || bottomY >= WORLD_HEIGHT) continue;
                
                // Set flat water surface - only if block is not a tree/structure
                if (waterSurfaceY >= 0 && waterSurfaceY < WORLD_HEIGHT && grid[waterSurfaceY] && grid[waterSurfaceY][x]) {
                    const currentBlock = grid[waterSurfaceY][x];
                    // Only overwrite terrain blocks, not trees or structures
                    if (currentBlock === BlockType.GRASS || currentBlock === BlockType.DIRT || currentBlock === BlockType.SAND || 
                        currentBlock === BlockType.STONE || currentBlock === BlockType.AIR) {
                        grid[waterSurfaceY][x] = BlockType.WATER;
                    }
                }
                
                // Set sand only at the bottom (no dirt in water) - only overwrite terrain
                const actualBottom = Math.max(bottomY, waterSurfaceY + 1);
                if (actualBottom < WORLD_HEIGHT && grid[actualBottom] && grid[actualBottom][x]) {
                    const currentBlock = grid[actualBottom][x];
                    if (currentBlock === BlockType.DIRT || currentBlock === BlockType.GRASS || currentBlock === BlockType.STONE) {
                        grid[actualBottom][x] = BlockType.SAND; // Only sand at bottom
                        wallGrid[actualBottom][x] = BlockType.SAND;
                    }
                }
                
                // Fill space between water surface and bottom with air - but preserve structures
                for (let d = waterSurfaceY + 1; d < actualBottom && d < WORLD_HEIGHT; d++) {
                    if (grid[d] && grid[d][x]) {
                        const currentBlock = grid[d][x];
                        // Only clear terrain blocks, preserve trees/structures
                        if (currentBlock === BlockType.DIRT || currentBlock === BlockType.GRASS || 
                            currentBlock === BlockType.STONE || currentBlock === BlockType.SAND) {
                            grid[d][x] = BlockType.AIR;
                        }
                    }
                }
            }
        }
    }
};

const fillWater = (grid: number[][], startX: number, startY: number) => {
    // Attempts to fill a horizontal basin.
    const MAX_WIDTH = 12;
    
    // Scan Left
    let leftX = startX;
    while(leftX > 0 && leftX > startX - MAX_WIDTH) {
        if (grid[startY][leftX] !== BlockType.AIR) break; // Hit wall
        // Check floor
        if (grid[startY+1][leftX] === BlockType.AIR) return; // Floor drop-off (not a basin)
        leftX--;
    }

    // Scan Right
    let rightX = startX;
    while(rightX < WORLD_WIDTH && rightX < startX + MAX_WIDTH) {
        if (grid[startY][rightX] !== BlockType.AIR) break; // Hit wall
        if (grid[startY+1][rightX] === BlockType.AIR) return; // Floor drop-off
        rightX++;
    }

    // If we hit walls on both sides
    if (grid[startY][leftX] !== BlockType.AIR && grid[startY][rightX] !== BlockType.AIR) {
        for(let x = leftX + 1; x < rightX; x++) {
            if(x >= 0 && x < WORLD_WIDTH) grid[startY][x] = BlockType.WATER;
        }
    }
};

export const placeTree = (grid: number[][], wallGrid: number[][], rootX: number, rootY: number, type: 'oak' | 'pine' | 'beech') => {
  // Use grid dimensions for bounds to prevent crashes if constants mismatch
  const maxY = grid.length;
  const maxX = grid[0].length;
    
  const height = 10 + Math.floor(Math.random() * 8);
  
  let logType = BlockType.OAK_LOG;
  let leafType = BlockType.OAK_LEAVES;

  if (type === 'pine') {
      logType = BlockType.PINE_LOG;
      leafType = BlockType.PINE_LEAVES;
  } else if (type === 'beech') {
      logType = BlockType.BEECH_LOG;
      leafType = BlockType.BEECH_LEAVES;
  }

  // Trunk
  for (let i = 1; i <= height; i++) {
    const ly = (rootY - i) | 0;
    const lx = rootX | 0;
    if (ly >= 0) {
      grid[ly][lx] = logType;
      if (wallGrid[ly]) wallGrid[ly][lx] = logType;
    }
  }
  
  const crownY = (rootY - height) | 0;

  if (type === 'pine') {
      // Cone shape
      let width = 1;
      for (let y = 0; y < 12; y++) {
          if (y % 2 === 0) width++;
          const ly = (crownY + y) | 0;
          for (let lx = (rootX - width) | 0; lx <= (rootX + width); lx++) {
               if (ly < maxY && ly >= 0 && lx >= 0 && lx < maxX) {
                   if (grid[ly][lx] === BlockType.AIR) grid[ly][lx] = leafType;
               }
          }
      }
  } else if (type === 'oak') {
      // Round shape
      const radius = 3;
      for (let ox = -radius; ox <= radius; ox++) {
        for (let oy = -radius; oy <= radius; oy++) {
          if (Math.abs(ox) + Math.abs(oy) < 5) { 
             const lx = (rootX + ox) | 0;
             const ly = (crownY + oy) | 0;
             if (lx >= 0 && lx < maxX && ly >= 0 && ly < maxY) {
                if (grid[ly]?.[lx] === BlockType.AIR) grid[ly][lx] = leafType;
             }
          }
        }
      }
  } else if (type === 'beech') {
      // Tall, slightly sparse
      const radius = 2;
      for (let oy = -2; oy <= 2; oy++) {
          for (let ox = -radius; ox <= radius; ox++) {
              if (Math.random() > 0.2) {
                 const lx = (rootX + ox) | 0;
                 const ly = (crownY + oy) | 0;
                 if (lx >= 0 && lx < maxX && ly >= 0 && ly < maxY) {
                    if (grid[ly]?.[lx] === BlockType.AIR) grid[ly][lx] = leafType;
                 }
              }
          }
      }
  }
};

const generateMobs = (grid: number[][], rng: PseudoRandom, surfaceLevel: number): Mob[] => {
    const mobs: Mob[] = [];
    
    // 1. Surface Animals (Rabbits, Wolves)
    const rabbitCount = Math.floor(WORLD_WIDTH * 0.05); 
    for(let i=0; i<rabbitCount; i++) {
        const x = Math.floor(rng.next() * WORLD_WIDTH);
        // Find surface y
        let y = 0;
        for(let sy = 0; sy < surfaceLevel + 20; sy++) {
            if (grid[sy][x] !== BlockType.AIR) {
                y = sy;
                break;
            }
        }
        
        if (y > 0 && grid[y][x] === BlockType.GRASS) {
             const surfaceRand = Math.random();
             mobs.push({
                x: x * TILE_SIZE,
                y: (y - 1) * TILE_SIZE,
                vx: 0,
                vy: 0,
                type: surfaceRand > 0.85 ? 'wolf' : 'rabbit',
                life: surfaceRand > 0.85 ? 80 : 10
            });
        }
    }

    // 2. Underground Mobs
    const mobCount = Math.floor(WORLD_WIDTH * WORLD_HEIGHT * 0.00015); 
    
    for(let i=0; i<mobCount; i++) {
        const x = Math.floor(rng.next() * WORLD_WIDTH);
        const y = Math.floor(surfaceLevel + 20 + rng.next() * (WORLD_HEIGHT - surfaceLevel - 30));
        
        // Integer checks
        if (y < 0 || y >= WORLD_HEIGHT || x < 0 || x >= WORLD_WIDTH) continue;

        if (grid[y][x] === BlockType.AIR) {
            let type: Mob['type'] = 'firefly';
            
            // Depth logic
            const depth = y / WORLD_HEIGHT;

            // Check surroundings for specific spawns
            const onGround = grid[y+1]?.[x] !== BlockType.AIR;
            const nearWater = grid[y+1]?.[x] === BlockType.WATER || grid[y]?.[x+1] === BlockType.WATER;
            const nearShroom = grid[y+1]?.[x] === BlockType.MUSHROOM;
            const isDay = true; // Simplified - could use world.time

            if (depth > 0.8) {
                // Hell layer / Nether
                const hellRand = Math.random();
                // Fixed: Don't spawn 'ghast' (not available mob type)
                if (hellRand > 0.85) type = 'skeleton';
                else if (hellRand > 0.7) type = 'beetle';
                else if (hellRand > 0.4) type = 'skeleton';
                else type = 'zombie';
                // Mid underground
                const groundRand = Math.random();
                // Only assign valid Mob['type'] values here
                if (groundRand > 0.6) type = 'crab';
                else if (groundRand > 0.3) type = 'spider';
                else type = 'zombie';
                type = 'snail';
            } else if (isDay && y < surfaceLevel + 20) { // Surface day
                type = 'rabbit';
            } else if (!isDay && y < surfaceLevel + 50) { // Surface night
                const nightRand = Math.random();
                // Remove 'enderman', only allow valid mob types at night
                if (nightRand > 0.85) type = 'wolf';
                else if (nightRand > 0.5) type = 'spider';
                else type = 'zombie';
            } else {
                const airRand = Math.random();
                if (airRand > 0.7) type = 'bat';
                else if (airRand > 0.4) type = 'firefly';
                else type = 'spider';
            }

            mobs.push({
                x: x * TILE_SIZE,
                y: y * TILE_SIZE,
                vx: (Math.random() - 0.5),
                vy: (Math.random() - 0.5),
                type: type,
                life: 100 
            });
        }
    }
    return mobs;
};

// Generate NPCs in villages
const generateNPCs = (grid: number[][], rng: PseudoRandom, surfaceLevel: number): NPC[] => {
    const npcs: NPC[] = [];
    const villageCount = 3; // Number of villages to generate
    
    for (let v = 0; v < villageCount; v++) {
        const villageX = Math.floor(rng.next() * (WORLD_WIDTH - 100)) + 50;
        const villageY = surfaceLevel - 5; // Just above surface
        
        // Find ground level at village X - scan from SURFACE DOWN (not from top)
        // Start from surface level and go down to find the first solid block
        let groundY = surfaceLevel;
        for (let y = surfaceLevel; y < Math.min(surfaceLevel + 20, WORLD_HEIGHT); y++) {
            if (grid[y] && grid[y][villageX] && 
                grid[y][villageX] !== BlockType.AIR && 
                grid[y][villageX] !== BlockType.WATER) {
                groundY = y;
                break;
            }
        }
        
        // If no ground found near surface, use surface level
        if (groundY >= surfaceLevel + 20 || groundY < surfaceLevel) {
            groundY = surfaceLevel;
        }
        
        // Create a small platform for the village
        const platformWidth = 20;
        const platformX = villageX - platformWidth / 2;
        
        for (let x = platformX; x < platformX + platformWidth; x++) {
            if (x >= 0 && x < WORLD_WIDTH && groundY >= 0 && groundY < WORLD_HEIGHT) {
                // Create platform above ground
                if (grid[groundY]?.[x] === BlockType.AIR) {
                    grid[groundY][x] = BlockType.PLANKS;
                }
            }
        }
        
        // Spawn NPCs on the platform (above ground, not below)
        const npcTypes: NPC['type'][] = ['merchant', 'blacksmith', 'alchemist'];
        const npcCount = 2 + Math.floor(rng.next() * 2); // 2-3 NPCs per village
        
        for (let i = 0; i < npcCount; i++) {
            const npcX = (platformX + 5 + i * 6) * TILE_SIZE;
            const npcY = (groundY - 1) * TILE_SIZE; // One tile above ground
            const npcType = npcTypes[Math.floor(rng.next() * npcTypes.length)];
            
            // Generate trades based on NPC type
            const trades: Trade[] = generateNPCTrades(npcType, rng);
            
            npcs.push({
                x: npcX,
                y: npcY,
                vx: 0,
                vy: 0,
                type: npcType,
                dialogue: generateNPCDialogue(npcType),
                trades: trades,
                id: `npc_${v}_${i}`,
                facingRight: rng.next() > 0.5,
                idleTimer: Math.floor(rng.next() * 100)
            });
        }
    }
    
    return npcs;
};

// Generate Dungeons
export const generateDungeons = (
    grid: number[][],
    rng: PseudoRandom,
    surfaceLevel: number
): any[] => {
    const dungeons: any[] = [];
    const dungeonCount = 3 + Math.floor(rng.next() * 3); // 3-5 dungeons

    for (let d = 0; d < dungeonCount; d++) {
        // Find a good location for dungeon (deep underground, in stone)
        let dungeonX = 0;
        let dungeonY = 0;
        let found = false;
        
        for (let attempts = 0; attempts < 100; attempts++) {
            const testX = Math.floor(rng.next() * WORLD_WIDTH);
            const testY = Math.floor((surfaceLevel + 100) + rng.next() * (WORLD_HEIGHT - surfaceLevel - 150));
            
            // Check if there's enough solid stone around
            let solidCount = 0;
            for (let dy = -20; dy <= 20; dy++) {
                for (let dx = -20; dx <= 20; dx++) {
                    const checkX = testX + dx;
                    const checkY = testY + dy;
                    if (checkX >= 0 && checkX < WORLD_WIDTH && checkY >= 0 && checkY < WORLD_HEIGHT) {
                        if (grid[checkY] && grid[checkY][checkX] === BlockType.STONE) {
                            solidCount++;
                        }
                    }
                }
            }
            
            if (solidCount > 800) { // Enough solid stone
                dungeonX = testX;
                dungeonY = testY;
                found = true;
                break;
            }
        }
        
        if (!found) continue;
        
        // Generate dungeon structure
        const dungeonWidth = 40 + Math.floor(rng.next() * 30);
        const dungeonHeight = 30 + Math.floor(rng.next() * 30);
        const roomCount = 3 + Math.floor(rng.next() * 4); // 3-6 rooms
        
        const rooms: Array<{ x: number; y: number; width: number; height: number; type: 'normal' | 'treasure' | 'boss' }> = [];
        const bossRoom = {
            x: dungeonX - 15,
            y: dungeonY - 10,
            width: 20,
            height: 15
        };
        rooms.push({ ...bossRoom, type: 'boss' });
        
        // Generate main room (entrance)
        const mainRoom = {
            x: dungeonX - 8,
            y: dungeonY,
            width: 16,
            height: 12
        };
        rooms.push({ ...mainRoom, type: 'normal' });
        
        // Generate additional rooms
        for (let r = 0; r < roomCount - 2; r++) {
            const roomX = dungeonX + Math.floor((rng.next() - 0.5) * 30);
            const roomY = dungeonY + Math.floor((rng.next() - 0.5) * 25);
            const roomW = 8 + Math.floor(rng.next() * 8);
            const roomH = 6 + Math.floor(rng.next() * 6);
            
            rooms.push({
                x: roomX,
                y: roomY,
                width: roomW,
                height: roomH,
                type: rng.next() > 0.7 ? 'treasure' : 'normal'
            });
        }
        
        // Carve out dungeon rooms in grid
        rooms.forEach(room => {
            // Carve room
            for (let ry = room.y - room.height / 2; ry < room.y + room.height / 2; ry++) {
                for (let rx = room.x - room.width / 2; rx < room.x + room.width / 2; rx++) {
                    if (rx >= 0 && rx < WORLD_WIDTH && ry >= 0 && ry < WORLD_HEIGHT) {
                        if (grid[ry]) {
                            grid[ry][rx] = BlockType.AIR;
                        }
                    }
                }
            }
            
            // Place dungeon bricks as walls (optional - can leave as air for now)
            // Place floor
            for (let ry = room.y + room.height / 2; ry < room.y + room.height / 2 + 1; ry++) {
                for (let rx = room.x - room.width / 2; rx < room.x + room.width / 2; rx++) {
                    if (rx >= 0 && rx < WORLD_WIDTH && ry >= 0 && ry < WORLD_HEIGHT) {
                        if (grid[ry] && grid[ry][rx] === BlockType.AIR) {
                            grid[ry][rx] = BlockType.DUNGEON_BRICK; // Floor
                        }
                    }
                }
            }
            
            // Place special blocks in treasure/boss rooms
            if (room.type === 'treasure') {
                const chestX = room.x;
                const chestY = room.y - 2;
                if (chestX >= 0 && chestX < WORLD_WIDTH && chestY >= 0 && chestY < WORLD_HEIGHT) {
                    if (grid[chestY]) {
                        grid[chestY][chestX] = BlockType.DUNGEON_CHEST;
                    }
                }
            } else if (room.type === 'boss') {
                // Place spawner in boss room
                const spawnerX = room.x;
                const spawnerY = room.y;
                if (spawnerX >= 0 && spawnerX < WORLD_WIDTH && spawnerY >= 0 && spawnerY < WORLD_HEIGHT) {
                    if (grid[spawnerY]) {
                        grid[spawnerY][spawnerX] = BlockType.DUNGEON_SPAWNER;
                    }
                }
            }
        });
        
        // Connect rooms with corridors (simple approach)
        for (let i = 0; i < rooms.length - 1; i++) {
            const room1 = rooms[i];
            const room2 = rooms[i + 1];
            
            // Horizontal corridor
            const startX = Math.min(room1.x, room2.x);
            const endX = Math.max(room1.x, room2.x);
            const corridorY = Math.floor((room1.y + room2.y) / 2);
            
            for (let cx = startX; cx <= endX; cx++) {
                if (cx >= 0 && cx < WORLD_WIDTH && corridorY >= 0 && corridorY < WORLD_HEIGHT) {
                    if (grid[corridorY]) {
                        grid[corridorY][cx] = BlockType.AIR;
                        if (grid[corridorY + 1]) grid[corridorY + 1][cx] = BlockType.DUNGEON_BRICK; // Floor
                    }
                }
            }
            
            // Vertical corridor
            const startY = Math.min(room1.y, room2.y);
            const endY = Math.max(room1.y, room2.y);
            const corridorX = room2.x;
            
            for (let cy = startY; cy <= endY; cy++) {
                if (corridorX >= 0 && corridorX < WORLD_WIDTH && cy >= 0 && cy < WORLD_HEIGHT) {
                    if (grid[cy]) {
                        grid[cy][corridorX] = BlockType.AIR;
                        if (grid[cy + 1]) grid[cy + 1][corridorX] = BlockType.DUNGEON_BRICK; // Floor
                    }
                }
            }
        }
        
        dungeons.push({
            id: `dungeon_${d}`,
            x: dungeonX,
            y: dungeonY,
            width: dungeonWidth,
            height: dungeonHeight,
            roomCount: rooms.length,
            cleared: false,
            bossRoom: bossRoom,
            rooms: rooms
        });
    }
    
    return dungeons;
};

// Generate trades for NPCs
const generateNPCTrades = (type: NPC['type'], rng: PseudoRandom): Trade[] => {
    const trades: Trade[] = [];
    
    switch (type) {
        case 'merchant':
            // Merchant trades: Common items for materials
            trades.push(
                { give: { id: BlockType.IRON_ORE, count: 5 }, receive: { id: BlockType.GOLD_ORE, count: 2 } },
                { give: { id: BlockType.COAL_ORE, count: 10 }, receive: { id: BlockType.IRON_ORE, count: 3 } },
                { give: { id: BlockType.LEATHER, count: 5 }, receive: { id: BlockType.IRON_ORE, count: 2 } },
                { give: { id: BlockType.GOLD_INGOT, count: 1 }, receive: { id: BlockType.DIAMOND, count: 1 } }
            );
            break;
        case 'blacksmith':
            // Blacksmith trades: Ores for tools/armor
            trades.push(
                { give: { id: BlockType.IRON_INGOT, count: 5 }, receive: { id: BlockType.IRON_SWORD, count: 1 } },
                { give: { id: BlockType.IRON_INGOT, count: 8 }, receive: { id: BlockType.IRON_PICKAXE, count: 1 } },
                { give: { id: BlockType.GOLD_INGOT, count: 3 }, receive: { id: BlockType.IRON_HELMET, count: 1 } },
                { give: { id: BlockType.PLATINUM_INGOT, count: 2 }, receive: { id: BlockType.PLATINUM_SWORD, count: 1 } }
            );
            break;
        case 'alchemist':
            // Alchemist trades: Materials for potions
            trades.push(
                { give: { id: BlockType.SLIME, count: 3 }, receive: { id: BlockType.POTION_HEALTH, count: 2 } },
                { give: { id: BlockType.GLOW_TULIP, count: 2 }, receive: { id: BlockType.POTION_LIGHT, count: 1 } },
                { give: { id: BlockType.MUSHROOM, count: 5 }, receive: { id: BlockType.POTION_SPEED, count: 1 } },
                { give: { id: BlockType.CRYSTAL, count: 1 }, receive: { id: BlockType.POTION_HEALTH, count: 5 } }
            );
            break;
    }
    
    return trades;
};

// Place jungle tree
const placeJungleTree = (grid: number[][], wallGrid: number[][], x: number, y: number, rng: PseudoRandom): void => {
    const height = 4 + Math.floor(rng.next() * 4); // 4-7 blocks tall
    
    // Trunk
    for (let i = 0; i < height && (y - i - 1) >= 0; i++) {
        if (grid[y - i - 1]) {
            grid[y - i - 1][x] = BlockType.JUNGLE_LOG;
        }
    }
    
    // Leaves - dense canopy
    const leafY = y - height;
    for (let ly = leafY - 1; ly <= leafY + 2; ly++) {
        for (let lx = x - 2; lx <= x + 2; lx++) {
            if (lx >= 0 && lx < WORLD_WIDTH && ly >= 0 && ly < WORLD_HEIGHT) {
                if (grid[ly] && grid[ly][lx] === BlockType.AIR) {
                    if (Math.abs(lx - x) + Math.abs(ly - leafY) <= 2 || rng.next() > 0.3) {
                        grid[ly][lx] = BlockType.JUNGLE_LEAVES;
                    }
                }
            }
        }
    }
    
    // Bamboo around jungle trees
    if (rng.next() > 0.7) {
        for (let bx = x - 1; bx <= x + 1; bx++) {
            if (bx >= 0 && bx < WORLD_WIDTH && grid[y] && grid[y][bx] === BlockType.GRASS) {
                if (grid[y-1] && grid[y-1][bx] === BlockType.AIR && rng.next() > 0.5) {
                    const bambooHeight = 2 + Math.floor(rng.next() * 3);
                    for (let by = y - 1; by >= y - bambooHeight && by >= 0; by--) {
                        if (grid[by]) grid[by][bx] = BlockType.BAMBOO;
                    }
                }
            }
        }
    }
};

// Generate dialogue for NPCs
const generateNPCDialogue = (type: NPC['type']): string[] => {
    switch (type) {
        case 'merchant':
            return [
                "Welcome, traveler!",
                "I have the finest goods in the land.",
                "Looking for a trade?",
                "Come back anytime!"
            ];
        case 'blacksmith':
            return [
                "Need weapons or armor?",
                "I craft the best gear around!",
                "Bring me ingots and I'll make you something special.",
                "Stay sharp out there!"
            ];
        case 'alchemist':
            return [
                "Ah, a fellow alchemist!",
                "My potions can help you on your journey.",
                "Trade me materials for powerful brews.",
                "Magic flows through everything..."
            ];
        default:
            return ["Hello!", "How can I help you?"];
    }
};
