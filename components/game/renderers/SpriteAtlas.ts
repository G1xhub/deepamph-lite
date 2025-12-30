// Sprite Atlas for pre-rendered block sprites
// This significantly improves performance by reusing rendered sprites instead of drawing each block individually
import { BlockType } from '../../../types';
import { BLOCK_COLORS, TILE_SIZE } from '../../../constants';
import { drawDetailedBlock } from './BlockRenderer';

export class SpriteAtlas {
    private atlasCanvas: HTMLCanvasElement;
    private atlasCtx: CanvasRenderingContext2D;
    private spriteMap: Map<BlockType, { x: number; y: number }> = new Map();
    private atlasSize: number = 512; // Atlas size in pixels (will fit 32x32 sprites in a grid)
    private spritesPerRow: number;
    public initialized: boolean = false;
    
    constructor() {
        this.atlasCanvas = document.createElement('canvas');
        this.atlasCanvas.width = this.atlasSize;
        this.atlasCanvas.height = this.atlasSize;
        this.atlasCtx = this.atlasCanvas.getContext('2d', { alpha: true, willReadFrequently: false })!;
        this.spritesPerRow = Math.floor(this.atlasSize / TILE_SIZE);
    }
    
    /**
     * Initialize the sprite atlas with all block types
     */
    initialize(world: any): void {
        if (this.initialized) return;
        
        // Clear atlas
        this.atlasCtx.clearRect(0, 0, this.atlasSize, this.atlasSize);
        
        let spriteIndex = 0;
        
        // Generate sprites for common blocks
        const commonBlocks: BlockType[] = [
            BlockType.DIRT,
            BlockType.STONE,
            BlockType.GRASS,
            BlockType.SAND,
            BlockType.COAL_ORE,
            BlockType.IRON_ORE,
            BlockType.GOLD_ORE,
            BlockType.PLANKS,
            BlockType.BRICK,
            BlockType.COBBLESTONE,
            BlockType.OAK_LOG,
            BlockType.PINE_LOG,
            BlockType.BEECH_LOG,
            BlockType.OAK_LEAVES,
            BlockType.PINE_LEAVES,
            BlockType.BEECH_LEAVES,
            BlockType.SNOW,
            BlockType.SNOW_BLOCK,
            BlockType.ICE,
            BlockType.GLASS,
        ];
        
        for (const blockType of commonBlocks) {
            if (spriteIndex >= this.spritesPerRow * this.spritesPerRow) break; // Atlas full
            
            const x = (spriteIndex % this.spritesPerRow) * TILE_SIZE;
            const y = Math.floor(spriteIndex / this.spritesPerRow) * TILE_SIZE;
            
            // Render block to atlas
            const baseColor = BLOCK_COLORS[blockType] || '#808080';
            
            // Create a temporary canvas for this sprite
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = TILE_SIZE;
            tempCanvas.height = TILE_SIZE;
            const tempCtx = tempCanvas.getContext('2d', { alpha: true })!;
            
            try {
                // Render block with full light (lightLevel = 1.0)
                drawDetailedBlock(tempCtx, world, blockType, 0, 0, 0, 0, baseColor, 1.0);
                
                // Copy to atlas
                this.atlasCtx.drawImage(tempCanvas, x, y);
                
                // Store position
                this.spriteMap.set(blockType, { x, y });
                
                spriteIndex++;
            } catch (e) {
                // If sprite generation fails for a block, skip it and continue
                console.warn(`Failed to generate sprite for block type ${blockType}:`, e);
            }
        }
        
        this.initialized = true;
    }
    
    /**
     * Get sprite coordinates for a block type
     */
    getSpriteCoords(blockType: BlockType): { x: number; y: number } | null {
        return this.spriteMap.get(blockType) || null;
    }
    
    /**
     * Check if a block type has a sprite in the atlas
     */
    hasSprite(blockType: BlockType): boolean {
        return this.spriteMap.has(blockType);
    }
    
    /**
     * Draw a sprite from the atlas
     */
    drawSprite(
        ctx: CanvasRenderingContext2D,
        blockType: BlockType,
        screenX: number,
        screenY: number,
        lightLevel: number = 1.0
    ): boolean {
        const coords = this.spriteMap.get(blockType);
        if (!coords) return false;
        
        // Apply lighting by adjusting global alpha
        const originalAlpha = ctx.globalAlpha;
        ctx.globalAlpha = lightLevel;
        
        // Draw sprite from atlas
        ctx.drawImage(
            this.atlasCanvas,
            coords.x, coords.y, TILE_SIZE, TILE_SIZE, // Source
            screenX, screenY, TILE_SIZE, TILE_SIZE     // Destination
        );
        
        ctx.globalAlpha = originalAlpha;
        
        return true;
    }
    
    /**
     * Draw multiple sprites efficiently (batch operation)
     */
    drawSpritesBatch(
        ctx: CanvasRenderingContext2D,
        sprites: Array<{ blockType: BlockType; screenX: number; screenY: number; lightLevel: number }>
    ): number {
        let drawn = 0;
        const originalAlpha = ctx.globalAlpha;
        
        // Group by light level for better batching
        const lightGroups = new Map<number, typeof sprites>();
        
        for (const sprite of sprites) {
            const lightKey = Math.floor(sprite.lightLevel * 10) / 10; // Round to 0.1
            if (!lightGroups.has(lightKey)) {
                lightGroups.set(lightKey, []);
            }
            lightGroups.get(lightKey)!.push(sprite);
        }
        
        // Draw each light group
        for (const [lightKey, group] of lightGroups) {
            ctx.globalAlpha = originalAlpha * lightKey;
            
            for (const sprite of group) {
                const coords = this.spriteMap.get(sprite.blockType);
                if (coords) {
                    try {
                        // Draw sprite from atlas
                        ctx.drawImage(
                            this.atlasCanvas,
                            coords.x, coords.y, TILE_SIZE, TILE_SIZE, // Source
                            sprite.screenX, sprite.screenY, TILE_SIZE, TILE_SIZE // Destination
                        );
                        drawn++;
                    } catch (e) {
                        // If drawImage fails, skip this sprite
                        console.warn(`Failed to draw sprite for block type ${sprite.blockType}:`, e);
                    }
                }
            }
        }
        
        ctx.globalAlpha = originalAlpha;
        
        return drawn;
    }
    
    /**
     * Clear the atlas (for re-initialization)
     */
    clear(): void {
        this.atlasCtx.clearRect(0, 0, this.atlasSize, this.atlasSize);
        this.spriteMap.clear();
        this.initialized = false;
    }
}

// Singleton instance
let atlasInstance: SpriteAtlas | null = null;

export const getSpriteAtlas = (): SpriteAtlas => {
    if (!atlasInstance) {
        atlasInstance = new SpriteAtlas();
    }
    return atlasInstance;
};

