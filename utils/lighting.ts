

import { World, BlockType } from '../types';
import { 
    LIGHT_DECAY_AIR, 
    LIGHT_DECAY_SOLID, 
    MAX_LIGHT, 
    isSolid,
    ITEM_DEFINITIONS
} from '../constants';

export interface LightingContext {
    startX: number;
    endX: number;
    startY: number;
    endY: number;
    lightMap: Float32Array; // Flattened 2D array for speed
    width: number;
    height: number;
}

export const computeVisibleLightMap = (
    world: World, 
    cameraX: number, 
    cameraY: number, 
    screenWidth: number, 
    screenHeight: number
): LightingContext => {
    // 1. Determine Bounds (Screen + Buffer)
    // Increased buffer to ensure light sources just off-screen bleed in correctly
    const buffer = 20;
    const worldW = world.width;
    const worldH = world.height;

    const startX = Math.max(0, Math.floor(cameraX / world.tileSize) - buffer);
    const endX = Math.min(worldW, Math.ceil((cameraX + screenWidth) / world.tileSize) + buffer);
    const startY = Math.max(0, Math.floor(cameraY / world.tileSize) - buffer);
    const endY = Math.min(worldH, Math.ceil((cameraY + screenHeight) / world.tileSize) + buffer);

    const width = Math.max(0, endX - startX);
    const height = Math.max(0, endY - startY);

    // Flattened array: index = y * width + x
    if (width === 0 || height === 0) {
        return { startX, endX, startY, endY, lightMap: new Float32Array(0), width: 0, height: 0 };
    }
    
    const lightMap = new Float32Array(width * height);
    const queue: number[] = []; // Queue for BFS [localIndex]

    // 2. Sky Light Calculation
    let skyBrightness = 0.1; // Default minimum night brightness
    if (world.time >= 300 && world.time < 1140) {
        // Day cycle
        if (world.time < 420) skyBrightness = (world.time - 300) / 120; // Sunrise
        else if (world.time > 1020) skyBrightness = 1.0 - ((world.time - 1020) / 120); // Sunset
        else skyBrightness = 1.0; // Noon
    }
    skyBrightness = Math.max(0.05, skyBrightness);

    // 3. Seed Light Sources (Sun + Blocks)
    
    for (let lx = 0; lx < width; lx++) {
        const wx = startX + lx;
        let sunlightBlocked = false;
        
        // Trace up to see if sunlight blocked (simple approximation)
        if (startY > 0) {
             let traceY = startY;
             while (traceY > 0 && traceY > startY - 20) { // Check 20 blocks up
                 if (!world.layers[traceY]) break;
                 const b = world.layers[traceY][wx];
                 const w = world.wallLayer[traceY][wx];
                 if (isSolid(b) || w !== BlockType.AIR) {
                     sunlightBlocked = true;
                     break;
                 }
                 traceY--;
             }
        }

        for (let ly = 0; ly < height; ly++) {
            const wy = startY + ly;
            const index = ly * width + lx;
            
            // Safety check for world bounds
            if (!world.layers[wy]) continue;
            
            const block = world.layers[wy][wx];
            const wall = world.wallLayer[wy][wx];
            const isBlockSolid = isSolid(block);
            const hasWall = wall !== BlockType.AIR;

            // Apply Sunlight
            if (!sunlightBlocked) {
                // If it's solid or has a wall, this block receives light, but stops it for the next
                lightMap[index] = Math.max(lightMap[index], skyBrightness);
                queue.push(index);
                
                if (isBlockSolid || hasWall) {
                    sunlightBlocked = true;
                }
            }

            // Apply Block Emission (Torches, Glowstones)
            const itemDef = ITEM_DEFINITIONS[block];
            if (itemDef && itemDef.emission) {
                const emission = itemDef.emission / 15.0;
                if (emission > lightMap[index]) {
                    lightMap[index] = emission;
                    queue.push(index);
                }
            }
        }
    }

    // 4. BFS Propagation
    let head = 0;
    while (head < queue.length) {
        const index = queue[head++];
        const lightLevel = lightMap[index];

        if (lightLevel <= 0.01) continue;

        const lx = index % width;
        const ly = Math.floor(index / width);

        // Neighbors (Up, Down, Left, Right)
        const neighbors = [
            { nx: lx, ny: ly - 1, idx: index - width },
            { nx: lx, ny: ly + 1, idx: index + width },
            { nx: lx - 1, ny: ly, idx: index - 1 },
            { nx: lx + 1, ny: ly, idx: index + 1 },
        ];

        for (const n of neighbors) {
            if (n.nx >= 0 && n.nx < width && n.ny >= 0 && n.ny < height) {
                const nWy = startY + n.ny;
                const nWx = startX + n.nx;
                
                if (!world.layers[nWy]) continue;
                
                const nBlock = world.layers[nWy][nWx];
                
                const decay = isSolid(nBlock) ? LIGHT_DECAY_SOLID : LIGHT_DECAY_AIR;
                const newLight = lightLevel - decay;

                if (newLight > lightMap[n.idx]) {
                    lightMap[n.idx] = newLight;
                    queue.push(n.idx);
                }
            }
        }
    }

    return { startX, endX, startY, endY, lightMap, width, height };
};