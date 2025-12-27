// Lighting cache module for performance optimization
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

let lightingCache: CachedLighting | null = null;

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

    // Check if cache is still valid
    if (lightingCache) {
        const cameraDeltaX = Math.abs(cameraX - lightingCache.cameraX);
        const cameraDeltaY = Math.abs(cameraY - lightingCache.cameraY);
        const timeDelta = now - lightingCache.timestamp;
        const worldTimeDelta = Math.abs(world.time - lightingCache.worldTime);

        // Cache is still valid if:
        // - Camera hasn't moved much
        // - Not too much real time has passed
        // - World time hasn't changed significantly (day/night cycle)
        if (
            cameraDeltaX < CACHE_CAMERA_THRESHOLD &&
            cameraDeltaY < CACHE_CAMERA_THRESHOLD &&
            timeDelta < CACHE_TIME_THRESHOLD &&
            worldTimeDelta < CACHE_WORLD_TIME_THRESHOLD
        ) {
            return lightingCache.context;
        }
    }

    // Compute new lighting
    try {
        const context = computeVisibleLightMap(world, cameraX, cameraY, effectiveWidth, effectiveHeight);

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
 * Invalidate lighting cache (call when world is modified)
 */
export const invalidateLightingCache = (): void => {
    lightingCache = null;
};

/**
 * Force refresh lighting cache on next frame
 */
export const forceRefreshLighting = (): void => {
    if (lightingCache) {
        lightingCache.timestamp = 0;
    }
};

