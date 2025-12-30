// Lighting cache module for performance optimization with chunk-based invalidation
import { World } from '../../types';
import { computeVisibleLightMap, LightingContext } from '../../utils/lighting';

interface CachedLighting {
    context: LightingContext;
    cameraX: number;
    cameraY: number;
    timestamp: number;
    worldTime: number;
}

// Cache invalidation thresholds
const CACHE_CAMERA_THRESHOLD = 32; // Re-compute if camera moved more than 32 pixels
const CACHE_TIME_THRESHOLD = 100; // Re-compute every 100ms minimum
const CACHE_WORLD_TIME_THRESHOLD = 5; // Re-compute if world time changed by 5 minutes

// Chunk-based invalidation
const CHUNK_SIZE = 16; // 16x16 tile chunks
const invalidatedChunks = new Set<string>(); // Format: "chunkX,chunkY"

let lightingCache: CachedLighting | null = null;

/**
 * Get chunk coordinates for a world position
 */
const getChunkCoords = (worldX: number, worldY: number): { chunkX: number; chunkY: number } => {
    return {
        chunkX: Math.floor(worldX / CHUNK_SIZE),
        chunkY: Math.floor(worldY / CHUNK_SIZE)
    };
};

/**
 * Check if any invalidated chunks overlap with the current viewport
 */
const hasInvalidatedChunksInViewport = (
    startX: number,
    endX: number,
    startY: number,
    endY: number
): boolean => {
    if (invalidatedChunks.size === 0) return false;
    
    const startChunkX = Math.floor(startX / CHUNK_SIZE);
    const endChunkX = Math.floor(endX / CHUNK_SIZE);
    const startChunkY = Math.floor(startY / CHUNK_SIZE);
    const endChunkY = Math.floor(endY / CHUNK_SIZE);
    
    for (let cy = startChunkY; cy <= endChunkY; cy++) {
        for (let cx = startChunkX; cx <= endChunkX; cx++) {
            if (invalidatedChunks.has(`${cx},${cy}`)) {
                return true;
            }
        }
    }
    
    return false;
};

/**
 * Get cached lighting context or compute new one if cache is invalid
 */
export const getCachedLighting = (
    world: World,
    cameraX: number,
    cameraY: number,
    effectiveWidth: number,
    effectiveHeight: number
): LightingContext => {
    const now = Date.now();
    
    // Calculate viewport bounds
    const buffer = 20;
    const worldW = world.width;
    const worldH = world.height;
    const startX = Math.max(0, Math.floor(cameraX / world.tileSize) - buffer);
    const endX = Math.min(worldW, Math.ceil((cameraX + effectiveWidth) / world.tileSize) + buffer);
    const startY = Math.max(0, Math.floor(cameraY / world.tileSize) - buffer);
    const endY = Math.min(worldH, Math.ceil((cameraY + effectiveHeight) / world.tileSize) + buffer);

    // Check if cache is still valid
    if (lightingCache) {
        const cameraDeltaX = Math.abs(cameraX - lightingCache.cameraX);
        const cameraDeltaY = Math.abs(cameraY - lightingCache.cameraY);
        const timeDelta = now - lightingCache.timestamp;
        const worldTimeDelta = Math.abs(world.time - lightingCache.worldTime);
        const hasInvalidatedChunks = hasInvalidatedChunksInViewport(startX, endX, startY, endY);

        // Cache is still valid if:
        // - Camera hasn't moved much
        // - Not too much real time has passed
        // - World time hasn't changed significantly (day/night cycle)
        // - No invalidated chunks in viewport
        if (
            cameraDeltaX < CACHE_CAMERA_THRESHOLD &&
            cameraDeltaY < CACHE_CAMERA_THRESHOLD &&
            timeDelta < CACHE_TIME_THRESHOLD &&
            worldTimeDelta < CACHE_WORLD_TIME_THRESHOLD &&
            !hasInvalidatedChunks
        ) {
            return lightingCache.context;
        }
    }

    // Compute new lighting
    try {
        const context = computeVisibleLightMap(world, cameraX, cameraY, effectiveWidth, effectiveHeight);

        // Clear invalidated chunks in viewport after recomputing
        const startChunkX = Math.floor(startX / CHUNK_SIZE);
        const endChunkX = Math.floor(endX / CHUNK_SIZE);
        const startChunkY = Math.floor(startY / CHUNK_SIZE);
        const endChunkY = Math.floor(endY / CHUNK_SIZE);
        
        for (let cy = startChunkY; cy <= endChunkY; cy++) {
            for (let cx = startChunkX; cx <= endChunkX; cx++) {
                invalidatedChunks.delete(`${cx},${cy}`);
            }
        }

        // Update cache
        lightingCache = {
            context,
            cameraX,
            cameraY,
            timestamp: now,
            worldTime: world.time
        };

        return context;
    } catch (e) {
        // Fallback lighting if calculation crashes
        console.warn("Lighting calculation failed", e);
        return {
            startX: 0,
            endX: 0,
            startY: 0,
            endY: 0,
            lightMap: new Float32Array(0),
            width: 0,
            height: 0
        };
    }
};

/**
 * Invalidate lighting cache for a specific world position (chunk-based)
 */
export const invalidateLightingCache = (worldX?: number, worldY?: number): void => {
    if (worldX !== undefined && worldY !== undefined) {
        // Invalidate specific chunk
        const { chunkX, chunkY } = getChunkCoords(worldX, worldY);
        invalidatedChunks.add(`${chunkX},${chunkY}`);
        
        // Also invalidate neighboring chunks (light can spread)
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                invalidatedChunks.add(`${chunkX + dx},${chunkY + dy}`);
            }
        }
    } else {
        // Invalidate entire cache
        lightingCache = null;
        invalidatedChunks.clear();
    }
};

/**
 * Clear invalidated chunks after lighting has been recomputed
 */
export const clearInvalidatedChunks = (): void => {
    invalidatedChunks.clear();
};

/**
 * Force refresh lighting cache on next frame
 */
export const forceRefreshLighting = (): void => {
    if (lightingCache) {
        lightingCache.timestamp = 0;
    }
};

