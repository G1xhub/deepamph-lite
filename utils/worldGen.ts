
import { BlockType, World, Mob } from '../types';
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
  
  for (let x = 0; x < WORLD_WIDTH; x++) {
     const noise = Math.sin(x * 0.01) * 15 + Math.sin(x * 0.005) * 30 + Math.sin(x * 0.02) * 5;
     heights[x] = surfaceLevel + Math.floor(noise);
  }

  // 2. Fill Blocks & Walls (Base Terrain)
  for (let x = 0; x < WORLD_WIDTH; x++) {
    const h = heights[x];
    const isDesert = x < WORLD_WIDTH * 0.15; // Small desert on left

    for (let y = 0; y < WORLD_HEIGHT; y++) {
      // -- Background Walls --
      if (y > h) {
        if (isDesert) wallGrid[y][x] = BlockType.SAND; 
        else wallGrid[y][x] = BlockType.DIRT; 
        
        if (y > h + 40) wallGrid[y][x] = BlockType.STONE; 
      }

      // -- Foreground Blocks --
      if (y < h) {
        grid[y][x] = BlockType.AIR;
      } else if (y === h) {
        grid[y][x] = isDesert ? BlockType.SAND : BlockType.GRASS;
      } else if (y > h && y < h + 8) { 
        // Variable dirt depth
        const dirtDepth = 5 + Math.floor(rng.next() * 7);
        // Dithering for stone transition
        const isTransition = y > h + dirtDepth - 2;
        if (isTransition && rng.next() > 0.5) grid[y][x] = BlockType.STONE;
        else grid[y][x] = isDesert ? BlockType.SAND : BlockType.DIRT;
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
               if (r > 0.995 && depth > 0.8) grid[y][x] = BlockType.ADAMANTITE_ORE;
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

    // 3. Generate Trees
    if (!isDesert && grid[h][x] === BlockType.GRASS && rng.next() > 0.95 && x > 5 && x < WORLD_WIDTH - 5) {
      let crowded = false;
      for(let k=-3; k<=3; k++) {
          if (grid[h-1][x+k] !== BlockType.AIR) crowded = true;
      }
      
      if (!crowded) {
          const typeRand = rng.next();
          let treeType: 'oak'|'pine'|'beech' = 'beech';
          if (h < surfaceLevel - 10 || typeRand > 0.7) treeType = 'pine';
          else if (typeRand > 0.4) treeType = 'oak';
          
          placeTree(grid, wallGrid, x, h, treeType);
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

  return {
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    tileSize: TILE_SIZE,
    layers: grid, 
    wallLayer: wallGrid,
    mobs: mobs,
    time: 400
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
    for(let i=0; i<5; i++) {
        const newMap = JSON.parse(JSON.stringify(caveMap));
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
    
    // 1. Surface Animals (Rabbits)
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
             mobs.push({
                x: x * TILE_SIZE,
                y: (y - 1) * TILE_SIZE,
                vx: 0,
                vy: 0,
                type: 'rabbit',
                life: 10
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

            if (depth > 0.8) {
                // Hell layer
                type = 'beetle';
            } else if (depth > 0.4 && onGround) {
                type = 'crab';
            } else if (nearWater || nearShroom) {
                type = 'snail';
            } else {
                type = Math.random() > 0.5 ? 'bat' : 'firefly';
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
