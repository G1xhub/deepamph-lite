// Entity (Mob/Boss/NPC) AI and updates module
import { World, Player, Mob, Boss, NPC, BlockType } from '../../types';
import { TILE_SIZE, GRAVITY, isSolid, MOB_STATS } from '../../constants';
import { safeGetBlock, isInViewport, distanceSquared } from './physics';

// AI update frequency - only update mobs every N frames for performance
const MOB_AI_UPDATE_INTERVAL = 2;

/**
 * Update all mobs with optimized AI
 */
export const updateMobs = (
    world: World,
    player: Player,
    cameraX: number,
    cameraY: number,
    viewWidth: number,
    viewHeight: number,
    frameCounter: number
): void => {
    const playerCenterX = player.x + player.width / 2;
    const playerCenterY = player.y + player.height / 2;
    
    // Only run AI every N frames for distant mobs
    const runFullAI = frameCounter % MOB_AI_UPDATE_INTERVAL === 0;

    world.mobs.forEach(mob => {
        const stats = MOB_STATS[mob.type] || MOB_STATS['firefly'];
        
        // Check if mob is visible or near viewport
        const isVisible = isInViewport(mob.x, mob.y, 16, 16, cameraX, cameraY, viewWidth, viewHeight, 200);
        const distSq = distanceSquared(mob.x, mob.y, playerCenterX, playerCenterY);
        const isNearPlayer = distSq < 500 * 500; // Within 500 pixels
        
        // Skip AI for distant, off-screen mobs
        if (!isVisible && !isNearPlayer && !runFullAI) {
            // Still apply basic physics
            mob.vy += GRAVITY;
            mob.x += mob.vx;
            mob.y += mob.vy;
            return;
        }

        // Run full AI
        updateMobAI(mob, player, world, stats, playerCenterX, playerCenterY);
    });
};

/**
 * Update individual mob AI
 */
const updateMobAI = (
    mob: Mob,
    player: Player,
    world: World,
    stats: { hp: number; damage: number; speed: number },
    playerCenterX: number,
    playerCenterY: number
): void => {
    const dx = playerCenterX - mob.x;
    const dy = playerCenterY - mob.y;
    const distSq = dx * dx + dy * dy;
    const dist = Math.sqrt(distSq);

    switch (mob.type) {
        case 'rabbit':
            // Langsamere Hasen-Bewegung
            if (Math.abs(mob.vy) < 0.1 && Math.random() > 0.990) {
                mob.vy = -1.8; // Reduziert von -2.8
                mob.vx = (Math.random() - 0.5) * 0.8; // Reduziert von 1.5
            }
            mob.vx *= 0.92; // Langsamere Dämpfung
            mob.vy += GRAVITY;
            break;

        case 'bat':
            if (dist < 300) {
                mob.vx += (dx / dist) * 0.1;
                mob.vy += (dy / dist) * 0.1;
            }
            mob.vx *= 0.95;
            mob.vy *= 0.95;
            break;

        case 'wolf':
            if (dist < 200) {
                mob.vx += (dx / dist) * 0.15;
                if (Math.abs(mob.vy) < 0.1 && Math.random() > 0.98) {
                    mob.vy = -4;
                }
            } else if (Math.abs(mob.vx) < 0.5 && Math.random() > 0.95) {
                mob.vx = (Math.random() - 0.5) * 2;
            }
            mob.vx *= 0.92;
            mob.vy += GRAVITY;
            break;

        case 'spider':
            if (dist < 180) {
                mob.vx += (dx / dist) * 0.2;
                const nextTileX = Math.floor((mob.x + (mob.vx > 0 ? 20 : -5)) / TILE_SIZE);
                const nextTileY = Math.floor(mob.y / TILE_SIZE);
                const blockAhead = safeGetBlock(world, nextTileX, nextTileY);
                if (blockAhead && isSolid(blockAhead)) {
                    mob.vy = -2;
                }
            } else if (Math.abs(mob.vx) < 0.5 && Math.random() > 0.96) {
                mob.vx = (Math.random() - 0.5) * 2.5;
            }
            mob.vx *= 0.88;
            mob.vy += GRAVITY * 0.8;
            break;

        case 'skeleton':
            if (dist < 250 && dist > 80) {
                mob.vx += (dx / dist) * 0.08;
            } else if (dist < 80) {
                mob.vx -= (dx / dist) * 0.1;
            } else if (Math.abs(mob.vx) < 0.5 && Math.random() > 0.97) {
                mob.vx = (Math.random() - 0.5) * 1.5;
            }
            mob.vx *= 0.93;
            mob.vy += GRAVITY;
            break;

        case 'zombie':
            if (dist < 300) {
                mob.vx += (dx / dist) * 0.05;
            } else if (Math.abs(mob.vx) < 0.3 && Math.random() > 0.98) {
                mob.vx = (Math.random() - 0.5) * 1;
            }
            mob.vx *= 0.95;
            mob.vy += GRAVITY;
            break;

        case 'firefly':
            mob.vx += (Math.random() - 0.5) * 0.1;
            mob.vy += (Math.random() - 0.5) * 0.1;
            mob.vx *= 0.95;
            mob.vy *= 0.95;
            break;

        default: // crab, beetle, snail
            if (Math.abs(mob.vx) < 0.5 && Math.random() > 0.95) {
                mob.vx = (Math.random() - 0.5) * 2;
            }
            if (dist < 150) {
                if (dx > 0) mob.vx += 0.1;
                else mob.vx -= 0.1;
                
                const nextTileX = Math.floor((mob.x + (mob.vx > 0 ? 20 : -5)) / TILE_SIZE);
                const nextTileY = Math.floor(mob.y / TILE_SIZE);
                const blockAhead = safeGetBlock(world, nextTileX, nextTileY);
                if (blockAhead && isSolid(blockAhead)) {
                    mob.vy = -3;
                }
            }
            mob.vy += GRAVITY;
            mob.vx *= 0.9;
            break;
    }

    // Speed limit
    if (Math.abs(mob.vx) > stats.speed) {
        mob.vx = mob.vx > 0 ? stats.speed : -stats.speed;
    }

    // Apply movement and collision
    mob.x += mob.vx;
    let mx = Math.floor(mob.x / TILE_SIZE);
    let my = Math.floor(mob.y / TILE_SIZE);
    if (isSolid(safeGetBlock(world, mx, my) || 0)) {
        mob.x -= mob.vx;
        mob.vx = -mob.vx * 0.5;
    }

    mob.y += mob.vy;
    mx = Math.floor(mob.x / TILE_SIZE);
    my = Math.floor(mob.y / TILE_SIZE);
    if (isSolid(safeGetBlock(world, mx, my) || 0)) {
        if (mob.vy > 0) mob.y = my * TILE_SIZE - (mob.type === 'rabbit' ? 12 : 16);
        mob.vy = 0;
    }
};

/**
 * Update all bosses
 */
export const updateBosses = (world: World, player: Player): void => {
    const playerCenterX = player.x + player.width / 2;
    const playerCenterY = player.y + player.height / 2;

    world.bosses.forEach(boss => {
        const dx = playerCenterX - boss.x;
        const dy = playerCenterY - boss.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        boss.attackCooldown = Math.max(0, boss.attackCooldown - 1);

        if (boss.type === 'cave_guardian') {
            if (dist < 400) {
                if (boss.attackCooldown === 0 && dist < 100) {
                    boss.vx = (dx / dist) * 8;
                    boss.vy = (dy / dist) * 4;
                    boss.attackCooldown = 120;
                    boss.attackPattern = (boss.attackPattern + 1) % 3;
                } else if (dist > 150) {
                    boss.vx += (dx / dist) * 0.05;
                }
            }
            boss.vx *= 0.95;
            boss.vy += GRAVITY * 0.5;
        } else if (boss.type === 'forest_king') {
            if (dist < 500) {
                if (boss.attackCooldown === 0 && dist < 80) {
                    boss.vy = -6;
                    boss.vx = (dx / dist) * 5;
                    boss.attackCooldown = 90;
                } else {
                    boss.vx += (dx / dist) * 0.1;
                }
            }
            boss.vx *= 0.92;
            boss.vy += GRAVITY;
        }

        // Update phase based on health
        const healthPercent = boss.life / boss.maxLife;
        if (healthPercent < 0.5 && boss.phase === 0) {
            boss.phase = 1;
        } else if (healthPercent < 0.25 && boss.phase === 1) {
            boss.phase = 2;
        }

        // Collision
        boss.x += boss.vx;
        let bx = Math.floor(boss.x / TILE_SIZE);
        let by = Math.floor(boss.y / TILE_SIZE);
        if (isSolid(safeGetBlock(world, bx, by) || 0)) {
            boss.x -= boss.vx;
            boss.vx = -boss.vx * 0.5;
        }

        boss.y += boss.vy;
        bx = Math.floor(boss.x / TILE_SIZE);
        by = Math.floor(boss.y / TILE_SIZE);
        if (isSolid(safeGetBlock(world, bx, by) || 0)) {
            if (boss.vy > 0) boss.y = by * TILE_SIZE - 32;
            boss.vy = 0;
        }
    });
};

/**
 * Update NPCs with simple idle AI
 */
export const updateNPCs = (world: World, frameCounter: number): void => {
    // Only update NPCs every 10 frames for performance
    if (frameCounter % 10 !== 0) return;

    world.npcs.forEach(npc => {
        npc.idleTimer++;
        
        // Simple idle movement - walk back and forth occasionally
        if (npc.idleTimer > 200 + Math.random() * 100) {
            npc.vx = (Math.random() - 0.5) * 0.5;
            npc.facingRight = npc.vx > 0;
            npc.idleTimer = 0;
        }
        
        // Apply movement
        npc.x += npc.vx;
        npc.vx *= 0.9; // Friction
        
        // Keep NPCs on their platform (simple boundary check)
        const tileX = Math.floor(npc.x / TILE_SIZE);
        const tileY = Math.floor(npc.y / TILE_SIZE);
        
        // Check if NPC is about to walk off platform
        if (safeGetBlock(world, tileX, tileY + 1) === BlockType.AIR) {
            // Turn around
            npc.vx = -npc.vx;
            npc.facingRight = npc.vx > 0;
        }
    });
};

/**
 * Try to spawn a new mob (with throttling)
 */
export const trySpawnMob = (world: World, frameCounter: number): void => {
    // Only try to spawn every ~100 frames
    if (frameCounter % 100 !== 0) return;
    
    const mobLimit = 50;
    if (world.mobs.length >= mobLimit) return;
    if (Math.random() > 0.5) return;

    const x = Math.floor(Math.random() * world.width);
    const y = Math.floor(Math.random() * world.height);

    if (safeGetBlock(world, x, y) === BlockType.AIR && safeGetBlock(world, x, y + 1) !== BlockType.AIR) {
        const depth = y / world.height;
        const isDay = world.time > 300 && world.time < 1100;

        if (depth < 0.25 && isDay) {
            if (safeGetBlock(world, x, y + 1) === BlockType.GRASS) {
                world.mobs.push({
                    x: x * TILE_SIZE,
                    y: y * TILE_SIZE,
                    vx: 0,
                    vy: 0,
                    type: 'rabbit',
                    life: 10
                });
            }
        }
    }
};

