// Batch rendering system for improved performance
import { World, BlockType } from '../../../types';
import { TILE_SIZE, BLOCK_COLORS } from '../../../constants';
import { safeGetBlock } from '../physics';
import { drawDetailedBlock } from './BlockRenderer';
import { getSpriteAtlas } from './SpriteAtlas';

interface BlockBatch {
    blockType: BlockType;
    positions: Array<{ wx: number; wy: number; screenX: number; screenY: number; lightLevel: number }>;
}

/**
 * Group blocks by type for batch rendering
 */
export const groupBlocksByType = (
    world: World,
    lighting: { startX: number; startY: number; width: number; height: number; lightMap: Float32Array },
    cameraX: number,
    cameraY: number,
    effectiveWidth: number,
    effectiveHeight: number
): Map<BlockType, BlockBatch> => {
    const batches = new Map<BlockType, BlockBatch>();
    
    for (let ly = 0; ly < lighting.height; ly++) {
        for (let lx = 0; lx < lighting.width; lx++) {
            const wx = (lighting.startX + lx) | 0;
            const wy = (lighting.startY + ly) | 0;
            
            const block = safeGetBlock(world, wx, wy);
            if (!block || block === BlockType.AIR) continue;
            
            const screenX = (wx * TILE_SIZE - cameraX) | 0;
            const screenY = (wy * TILE_SIZE - cameraY) | 0;
            
            // Frustum culling - skip blocks outside viewport
            if (screenX < -TILE_SIZE || screenX > effectiveWidth || screenY < -TILE_SIZE || screenY > effectiveHeight) {
                continue;
            }
            
            // Get light level
            const lightIndex = ly * lighting.width + lx;
            const lightLevel = lighting.lightMap[lightIndex] || 1.0;
            
            // Skip special blocks that need custom rendering (they will be rendered separately)
            if (needsCustomRendering(block)) {
                continue;
            }
            
            // Add to batch
            if (!batches.has(block)) {
                batches.set(block, { blockType: block, positions: [] });
            }
            batches.get(block)!.positions.push({ wx, wy, screenX, screenY, lightLevel });
        }
    }
    
    return batches;
};

/**
 * Check if block needs custom rendering (can't be batched)
 */
export const needsCustomRendering = (block: BlockType): boolean => {
    return (
        block === BlockType.WATER ||
        block === BlockType.SAPLING ||
        block === BlockType.CHEST ||
        block === BlockType.CANDLE ||
        block === BlockType.STALACTITE ||
        block === BlockType.STALAGMITE ||
        block === BlockType.TORCH ||
        block === BlockType.VINE ||
        block === BlockType.MUSHROOM ||
        block === BlockType.GLOW_TULIP ||
        block === BlockType.ANVIL ||
        block === BlockType.FURNACE ||
        block === BlockType.FARMLAND ||
        block === BlockType.CACTUS ||
        block === BlockType.SNOW_BLOCK ||
        block === BlockType.CORAL ||
        block === BlockType.GRASS || // Grass has special rendering
        block === BlockType.COBBLESTONE || // Has texture
        block === BlockType.GLASS || // Transparent
        block === BlockType.ICE || // Special rendering
        block === BlockType.SNOW || // Has texture
        block === BlockType.OAK_LEAVES || // Has special rendering
        block === BlockType.PINE_LEAVES ||
        block === BlockType.BEECH_LEAVES ||
        block === BlockType.JUNGLE_LEAVES ||
        block === BlockType.OAK_LOG || // Has bark texture
        block === BlockType.PINE_LOG ||
        block === BlockType.BEECH_LOG ||
        block === BlockType.JUNGLE_LOG ||
        block === BlockType.ENCHANTING_TABLE || // Custom rendering
        block === BlockType.SMITHING_TABLE ||
        block === BlockType.LOOM ||
        block === BlockType.CARTOGRAPHY_TABLE
    );
};

/**
 * Render batched blocks efficiently using sprite atlas when available
 */
export const renderBatchedBlocks = (
    ctx: CanvasRenderingContext2D,
    world: World,
    batches: Map<BlockType, BlockBatch>
): number => {
    let blocksRendered = 0;
    const spriteAtlas = getSpriteAtlas();
    
    // Separate blocks into sprite-atlas and fallback batches
    type BatchPositions = Array<{ wx: number; wy: number; screenX: number; screenY: number; lightLevel: number }>;
    const spriteBatches: Array<{ blockType: BlockType; positions: BatchPositions }> = [];
    const fallbackBatches: Array<{ blockType: BlockType; positions: BatchPositions }> = [];
    
    // TEMPORARILY DISABLE SPRITE ATLAS TO DEBUG RENDERING ISSUE
    // Check if sprite atlas is initialized
    const isAtlasInitialized = false; // DISABLED FOR DEBUG
    // const isAtlasInitialized = spriteAtlas && (spriteAtlas as any).initialized;
    
    for (const [blockType, batch] of batches) {
        // TEMPORARILY: Always use fallback rendering
        // if (isAtlasInitialized && spriteAtlas.hasSprite(blockType) && batch.positions.length > 5) {
        //     // Use sprite atlas for common blocks with many instances
        //     spriteBatches.push({ blockType, positions: batch.positions });
        // } else {
            // Use fallback rendering for special blocks or small batches
            fallbackBatches.push({ blockType, positions: batch.positions });
        // }
    }
    
    // Render sprite atlas batches (fast path)
    for (const { blockType, positions } of spriteBatches) {
        try {
            const sprites = positions.map(pos => ({
                blockType,
                screenX: pos.screenX,
                screenY: pos.screenY,
                lightLevel: pos.lightLevel
            }));
            
            const drawn = spriteAtlas.drawSpritesBatch(ctx, sprites);
            blocksRendered += drawn;
        } catch (e) {
            // If sprite atlas rendering fails, fall back to detailed rendering
            console.warn(`Sprite atlas rendering failed for ${blockType}, using fallback:`, e);
            const baseColor = BLOCK_COLORS[blockType];
            if (baseColor) {
                for (const pos of positions) {
                    drawDetailedBlock(ctx, world, blockType, pos.screenX, pos.screenY, pos.wx, pos.wy, baseColor, pos.lightLevel);
                    blocksRendered++;
                }
            }
        }
    }
    
    // Render fallback batches (detailed rendering)
    for (const { blockType, positions } of fallbackBatches) {
        const baseColor = BLOCK_COLORS[blockType];
        if (!baseColor) {
            console.warn(`No color found for block type: ${blockType}`);
            continue;
        }
        
        // Ensure opaque rendering - reset any alpha that might have been set
        ctx.globalAlpha = 1.0;
        
        const batchSize = positions.length;
        
        if (batchSize > 10) {
            // Large batch - use optimized rendering
            // Group by light level for better batching
            const lightGroups = new Map<number, typeof positions>();
            
            for (const pos of positions) {
                const lightKey = Math.floor(pos.lightLevel * 10) / 10; // Round to 0.1 precision
                if (!lightGroups.has(lightKey)) {
                    lightGroups.set(lightKey, []);
                }
                lightGroups.get(lightKey)!.push(pos);
            }
            
            // Render each light group
            for (const [lightKey, lightPositions] of lightGroups) {
                // Adjust color for lighting
                const adjustedColor = adjustColorForLight(baseColor, lightKey);
                
                // Debug: Log first block to verify colors
                if (blocksRendered === 0 && lightPositions.length > 0) {
                    console.log('First block rendering:', {
                        blockType,
                        baseColor,
                        adjustedColor,
                        lightKey,
                        samplePos: lightPositions[0]
                    });
                }
                
                // Ensure we're using opaque rendering
                ctx.globalAlpha = 1.0;
                ctx.fillStyle = adjustedColor;
                
                // Note: Browser may convert RGB to hex format, which is normal and not an error
                
                // Batch fill rectangles
                for (const pos of lightPositions) {
                    ctx.fillRect(pos.screenX, pos.screenY, TILE_SIZE, TILE_SIZE);
                    blocksRendered++;
                }
                
                // Add simple bevel effect
                ctx.globalAlpha = 1.0;
                ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
                for (const pos of lightPositions) {
                    ctx.fillRect(pos.screenX, pos.screenY, TILE_SIZE, 2);
                    ctx.fillRect(pos.screenX, pos.screenY, 2, TILE_SIZE);
                }
                
                ctx.globalAlpha = 1.0;
                ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
                for (const pos of lightPositions) {
                    ctx.fillRect(pos.screenX, pos.screenY + TILE_SIZE - 2, TILE_SIZE, 2);
                    ctx.fillRect(pos.screenX + TILE_SIZE - 2, pos.screenY, 2, TILE_SIZE);
                }
            }
        } else {
            // Small batch - use detailed rendering for better quality
            for (const pos of positions) {
                drawDetailedBlock(ctx, world, blockType, pos.screenX, pos.screenY, pos.wx, pos.wy, baseColor, pos.lightLevel);
                blocksRendered++;
            }
        }
    }
    
    return blocksRendered;
};

/**
 * Adjust color brightness based on light level
 */
const adjustColorForLight = (color: string, lightLevel: number): string => {
    // Ensure lightLevel is valid
    if (!Number.isFinite(lightLevel) || lightLevel < 0) lightLevel = 1.0;
    if (lightLevel > 1.0) lightLevel = 1.0;
    
    // Parse hex color
    const hex = color.replace('#', '');
    if (hex.length !== 6) return color; // Invalid color format, return as-is
    
    const r = parseInt(hex.substr(0, 2), 16);
    const g = parseInt(hex.substr(2, 2), 16);
    const b = parseInt(hex.substr(4, 2), 16);
    
    // Check for NaN
    if (isNaN(r) || isNaN(g) || isNaN(b)) return color;
    
    // Apply light level (0.0 to 1.0)
    const adjustedR = Math.max(0, Math.min(255, Math.floor(r * lightLevel)));
    const adjustedG = Math.max(0, Math.min(255, Math.floor(g * lightLevel)));
    const adjustedB = Math.max(0, Math.min(255, Math.floor(b * lightLevel)));
    
    return `rgb(${adjustedR},${adjustedG},${adjustedB})`;
};

