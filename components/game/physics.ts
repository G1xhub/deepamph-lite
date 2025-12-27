// Physics and collision detection module
import { World, Player, BlockType } from '../../types';
import { TILE_SIZE, isSolid } from '../../constants';

/**
 * Safe block getter with bounds checking
 */
export const safeGetBlock = (world: World, x: number, y: number): number | undefined => {
    const ix = x | 0;
    const iy = y | 0;
    if (iy < 0 || iy >= world.height || ix < 0 || ix >= world.width) return undefined;
    return world.layers[iy]?.[ix];
};

/**
 * Check and resolve collision for player on given axis
 */
export const checkCollision = (player: Player, world: World, axis: 'x' | 'y'): void => {
    const startX = Math.floor(player.x / TILE_SIZE);
    const endX = Math.floor((player.x + player.width) / TILE_SIZE);
    const startY = Math.floor(player.y / TILE_SIZE);
    const endY = Math.floor((player.y + player.height) / TILE_SIZE);

    for (let y = startY; y <= endY; y++) {
        for (let x = startX; x <= endX; x++) {
            const block = safeGetBlock(world, x, y);
            if (block && isSolid(block)) {
                if (axis === 'x') {
                    if (player.vx > 0) player.x = x * TILE_SIZE - player.width - 0.01;
                    else if (player.vx < 0) player.x = (x + 1) * TILE_SIZE + 0.01;
                    player.vx = 0;
                } else {
                    if (player.vy > 0) {
                        player.y = y * TILE_SIZE - player.height - 0.01;
                        player.isGrounded = true;
                    } else if (player.vy < 0) {
                        player.y = (y + 1) * TILE_SIZE + 0.01;
                    }
                    player.vy = 0;
                }
                return;
            }
        }
    }
};

/**
 * Find a safe spawn position in the world
 */
export const findSafeSpawn = (world: World): { x: number; y: number } => {
    const midX = Math.floor(world.width / 2);
    for (let y = 0; y < world.height; y++) {
        const block = world.layers[y]?.[midX];
        if (block && block !== BlockType.AIR && block !== BlockType.WATER) {
            return { x: midX * TILE_SIZE, y: (y - 3) * TILE_SIZE };
        }
    }
    return { x: midX * TILE_SIZE, y: 100 };
};

/**
 * Check if entity is within visible bounds (for culling)
 */
export const isInViewport = (
    entityX: number,
    entityY: number,
    entityWidth: number,
    entityHeight: number,
    cameraX: number,
    cameraY: number,
    viewWidth: number,
    viewHeight: number,
    padding: number = 50
): boolean => {
    return (
        entityX + entityWidth > cameraX - padding &&
        entityX < cameraX + viewWidth + padding &&
        entityY + entityHeight > cameraY - padding &&
        entityY < cameraY + viewHeight + padding
    );
};

/**
 * Calculate squared distance (avoids sqrt for performance)
 */
export const distanceSquared = (x1: number, y1: number, x2: number, y2: number): number => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    return dx * dx + dy * dy;
};

/**
 * Calculate actual distance
 */
export const distance = (x1: number, y1: number, x2: number, y2: number): number => {
    return Math.sqrt(distanceSquared(x1, y1, x2, y2));
};

