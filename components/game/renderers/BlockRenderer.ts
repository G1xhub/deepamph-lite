// Block rendering module with optimizations
import { World, BlockType } from '../../../types';
import { TILE_SIZE, BLOCK_COLORS, isSolid } from '../../../constants';
import { safeGetBlock } from '../physics';

/**
 * Get fire flicker effect value
 */
export const getFireFlicker = (time: number, seed: number): number => {
    const s1 = Math.sin(time * 8 + seed);
    const s2 = Math.sin(time * 19 + seed * 2);
    const s3 = Math.sin(time * 33 + seed * 0.5);
    return 1.0 + (s1 * 0.05 + s2 * 0.03 + s3 * 0.02);
};

/**
 * Draw a detailed block with textures and borders
 */
export const drawDetailedBlock = (
    ctx: CanvasRenderingContext2D,
    world: World,
    block: number,
    x: number,
    y: number,
    wx: number,
    wy: number,
    baseColor: string
): void => {
    // 1. Base Fill
    ctx.fillStyle = baseColor;
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

    // 2. Volume Bevel (Highlight & Shadow)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.fillRect(x, y, TILE_SIZE, 2);
    ctx.fillRect(x, y, 2, TILE_SIZE);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(x, y + TILE_SIZE - 2, TILE_SIZE, 2);
    ctx.fillRect(x + TILE_SIZE - 2, y, 2, TILE_SIZE);

    // 3. High-Fidelity Details (Deterministic Procedural Generation)
    const noise = Math.abs(Math.sin(wx * 12.9898 + wy * 78.233) * 43758.5453) % 1;

    // Stone types
    if (isStoneType(block)) {
        ctx.fillStyle = "rgba(0,0,0,0.15)";
        if (noise > 0.7) {
            ctx.fillRect(x + 4, y + 4, 6, 2);
            ctx.fillRect(x + 8, y + 2, 2, 6);
        } else if (noise > 0.4) {
            ctx.fillRect(x + 2, y + 10, 3, 3);
            ctx.fillRect(x + 10, y + 4, 2, 2);
        }
    } else if (block === BlockType.BRICK) {
        ctx.fillStyle = "rgba(0,0,0,0.3)";
        ctx.fillRect(x, y + 7, TILE_SIZE, 2);
        const isOffset = (wy % 2 === 0);
        if (isOffset) ctx.fillRect(x + 7, y + 9, 2, 7);
        else ctx.fillRect(x + 7, y, 2, 7);
    } else if (block === BlockType.PLANKS) {
        ctx.fillStyle = "rgba(0,0,0,0.1)";
        ctx.fillRect(x, y + 3, TILE_SIZE, 1);
        ctx.fillRect(x, y + 7, TILE_SIZE, 1);
        ctx.fillRect(x, y + 11, TILE_SIZE, 1);
    } else if (block === BlockType.DIRT || block === BlockType.GRASS) {
        ctx.fillStyle = "rgba(0,0,0,0.1)";
        if (noise > 0.5) ctx.fillRect(x + 2, y + 2, 4, 4);
        if (noise < 0.3) ctx.fillRect(x + 8, y + 8, 4, 4);
        if (noise > 0.8) ctx.fillRect(x + 10, y + 2, 2, 2);
    }

    // Ore details
    drawOreDetails(ctx, block, x, y);

    // 4. Connected Borders
    drawBlockBorders(ctx, world, block, x, y, wx, wy);
};

/**
 * Check if block is a stone-type
 */
const isStoneType = (block: number): boolean => {
    return block === BlockType.STONE ||
        block === BlockType.COAL_ORE ||
        block === BlockType.IRON_ORE ||
        block === BlockType.GOLD_ORE ||
        block === BlockType.MITHRIL_ORE ||
        block === BlockType.ADAMANTITE_ORE ||
        block === BlockType.DIAMOND_ORE ||
        block === BlockType.PLATINUM_ORE ||
        block === BlockType.OBSIDIAN;
};

/**
 * Draw ore-specific details and sparkles
 */
const drawOreDetails = (ctx: CanvasRenderingContext2D, block: number, x: number, y: number): void => {
    const time = Date.now();

    switch (block) {
        case BlockType.COAL_ORE:
            ctx.fillStyle = "#212121";
            ctx.fillRect(x + 4, y + 4, 4, 4);
            ctx.fillRect(x + 10, y + 10, 3, 3);
            break;
        case BlockType.IRON_ORE:
            ctx.fillStyle = "#d7ccc8";
            ctx.fillRect(x + 4, y + 4, 4, 4);
            ctx.fillRect(x + 10, y + 10, 3, 3);
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(x + 5, y + 5, 1, 1);
            break;
        case BlockType.GOLD_ORE:
            ctx.fillStyle = "#ffeb3b";
            ctx.fillRect(x + 4, y + 4, 4, 4);
            ctx.fillRect(x + 10, y + 10, 3, 3);
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(x + 5, y + 5, 2, 2);
            if (time % 1000 < 100) {
                ctx.fillStyle = "rgba(255,255,255,0.8)";
                ctx.fillRect(x + 4, y + 4, 4, 4);
            }
            break;
        case BlockType.MITHRIL_ORE:
            ctx.fillStyle = "#00e5ff";
            ctx.fillRect(x + 4, y + 4, 4, 4);
            ctx.fillRect(x + 8, y + 8, 3, 3);
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(x + 5, y + 5, 1, 1);
            if (time % 800 < 100) {
                ctx.fillStyle = "rgba(200,255,255,0.9)";
                ctx.fillRect(x + 5, y + 5, 2, 2);
            }
            break;
        case BlockType.ADAMANTITE_ORE:
            ctx.fillStyle = "#e040fb";
            ctx.fillRect(x + 3, y + 3, 5, 5);
            ctx.fillRect(x + 9, y + 9, 3, 3);
            if (time % 700 < 100) {
                ctx.fillStyle = "rgba(255,200,255,0.9)";
                ctx.fillRect(x + 4, y + 4, 2, 2);
            }
            break;
        case BlockType.DIAMOND_ORE:
            ctx.fillStyle = "#00e5ff";
            ctx.fillRect(x + 3, y + 3, 6, 6);
            ctx.fillRect(x + 9, y + 9, 3, 3);
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(x + 5, y + 5, 2, 2);
            if (time % 600 < 100) {
                ctx.fillStyle = "rgba(200,255,255,0.9)";
                ctx.fillRect(x + 4, y + 4, 4, 4);
            }
            break;
        case BlockType.PLATINUM_ORE:
            ctx.fillStyle = "#e5e5e5";
            ctx.fillRect(x + 3, y + 3, 5, 5);
            ctx.fillRect(x + 9, y + 9, 3, 3);
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(x + 4, y + 4, 1, 1);
            ctx.fillRect(x + 6, y + 6, 1, 1);
            break;
        case BlockType.OBSIDIAN:
            ctx.fillStyle = "#1a1a2e";
            ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            ctx.fillStyle = "rgba(100, 50, 150, 0.3)";
            ctx.fillRect(x + 2, y + 2, 4, 4);
            ctx.fillRect(x + 10, y + 10, 2, 2);
            break;
    }
};

/**
 * Draw connected block borders
 */
const drawBlockBorders = (
    ctx: CanvasRenderingContext2D,
    world: World,
    block: number,
    x: number,
    y: number,
    wx: number,
    wy: number
): void => {
    const borderThick = 2;
    const time = Date.now() / 1000;

    // Check top
    if (wy > 0 && !isSolid(safeGetBlock(world, wx, wy - 1) || 0)) {
        if (block === BlockType.GRASS) {
            const wind = Math.sin(time + wx * 0.1) * 2;
            ctx.fillStyle = "#66bb6a";
            ctx.fillRect(x + 2 + wind, y - 2, 2, 2);
            ctx.fillRect(x + 6 + wind, y - 3, 2, 3);
            ctx.fillRect(x + 12 + wind, y - 2, 2, 2);
            ctx.fillStyle = "rgba(0,0,0,0.2)";
            ctx.fillRect(x, y, TILE_SIZE, 3);
        } else {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
            ctx.fillRect(x, y, TILE_SIZE, borderThick);
            ctx.fillStyle = "rgba(255,255,255,0.05)";
            ctx.fillRect(x, y, TILE_SIZE, 1);
        }
    }

    // Check bottom
    if (wy < world.height - 1 && !isSolid(safeGetBlock(world, wx + 1, wy) || 0)) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.fillRect(x, y + TILE_SIZE - borderThick, TILE_SIZE, borderThick);
    }

    // Check left
    if (wx > 0 && !isSolid(safeGetBlock(world, wx - 1, wy) || 0)) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.fillRect(x, y, borderThick, TILE_SIZE);
    }

    // Check right
    if (wx < world.width - 1 && !isSolid(safeGetBlock(world, wx + 1, wy) || 0)) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.fillRect(x + TILE_SIZE - borderThick, y, borderThick, TILE_SIZE);
    }
};

/**
 * Draw special block (torch, chest, candle, etc.)
 * Returns true if the block was a special block and was rendered
 */
export const drawSpecialBlock = (
    ctx: CanvasRenderingContext2D,
    block: number,
    screenX: number,
    screenY: number,
    wx: number,
    wy: number
): boolean => {
    const time = Date.now() / 1000;

    switch (block) {
        case BlockType.WATER:
            ctx.fillStyle = 'rgba(33, 150, 243, 0.6)';
            ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
            return true;

        case BlockType.SAPLING:
            ctx.fillStyle = '#66bb6a';
            ctx.fillRect(screenX + 6, screenY + 4, 4, 12);
            ctx.fillStyle = '#4caf50';
            ctx.fillRect(screenX + 8, screenY + 4, 4, 4);
            return true;

        case BlockType.TORCH:
            drawTorch(ctx, screenX, screenY, time, wx, wy);
            return true;

        case BlockType.CANDLE:
            drawCandle(ctx, screenX, screenY, time, wx, wy);
            return true;

        case BlockType.CHEST:
            drawChest(ctx, screenX, screenY);
            return true;

        case BlockType.DOOR_CLOSED:
            drawDoor(ctx, screenX, screenY, false);
            return true;

        case BlockType.DOOR_OPEN:
            drawDoor(ctx, screenX, screenY, true);
            return true;

        default:
            return false;
    }
};

const drawTorch = (ctx: CanvasRenderingContext2D, x: number, y: number, time: number, wx: number, wy: number): void => {
    const flicker = getFireFlicker(time, wx * 10 + wy);
    
    // Handle
    ctx.fillStyle = '#5d4037';
    ctx.fillRect(x + 6, y + 6, 4, 10);
    
    // Flame
    ctx.fillStyle = '#ff9800';
    ctx.fillRect(x + 5, y + 2, 6, 4);
    ctx.fillStyle = '#ffeb3b';
    ctx.fillRect(x + 6, y + 3, 4, 2);
    
    // Glow
    const radius = 40 * flicker;
    const grad = ctx.createRadialGradient(
        x + TILE_SIZE / 2, y + 4, 2,
        x + TILE_SIZE / 2, y + 4, radius
    );
    grad.addColorStop(0, "rgba(255, 200, 100, 0.5)");
    grad.addColorStop(1, "rgba(255, 100, 0, 0)");
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x + TILE_SIZE / 2, y + 4, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
};

const drawCandle = (ctx: CanvasRenderingContext2D, x: number, y: number, time: number, wx: number, wy: number): void => {
    const flicker = getFireFlicker(time, wx * 10 + wy);
    const offX = 4;
    const offY = 2;
    
    // Stand
    ctx.fillStyle = '#ffd700';
    ctx.fillRect(x + offX, y + offY + 6, 8, 8);
    
    // Wax
    ctx.fillStyle = '#fff';
    ctx.fillRect(x + offX + 3, y + offY, 2, 6);
    
    // Flame
    ctx.fillStyle = '#ff3d00';
    ctx.fillRect(x + offX + 3, y + offY - 2, 2, 2);

    // Halo
    const radius = 50 * flicker;
    const grad = ctx.createRadialGradient(
        x + TILE_SIZE / 2, y + TILE_SIZE / 2, 2,
        x + TILE_SIZE / 2, y + TILE_SIZE / 2, radius
    );
    grad.addColorStop(0, "rgba(255, 200, 150, 0.4)");
    grad.addColorStop(1, "rgba(255, 100, 50, 0)");
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x + TILE_SIZE / 2, y + TILE_SIZE / 2, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
};

const drawChest = (ctx: CanvasRenderingContext2D, x: number, y: number): void => {
    const chestW = 12;
    const chestH = 10;
    const offX = (TILE_SIZE - chestW) / 2;
    const offY = TILE_SIZE - chestH;

    ctx.fillStyle = '#8d6e63';
    ctx.fillRect(x + offX, y + offY, chestW, chestH);
    ctx.fillStyle = '#a1887f';
    ctx.fillRect(x + offX, y + offY, chestW, 3);
    ctx.fillStyle = '#3e2723';
    ctx.fillRect(x + offX + 1, y + offY, 2, chestH);
    ctx.fillRect(x + offX + chestW - 3, y + offY, 2, chestH);
    ctx.fillRect(x + offX, y + offY + 3, chestW, 1);
    ctx.fillStyle = '#ffc107';
    ctx.fillRect(x + offX + 5, y + offY + 2, 2, 3);
};

const drawDoor = (ctx: CanvasRenderingContext2D, x: number, y: number, isOpen: boolean): void => {
    ctx.fillStyle = '#5d4037';
    
    if (isOpen) {
        ctx.fillRect(x, y, 4, TILE_SIZE);
        ctx.fillStyle = '#3e2723';
        ctx.fillRect(x + 2, y + 4, 2, 4);
    } else {
        ctx.fillRect(x + 2, y, TILE_SIZE - 4, TILE_SIZE);
        ctx.fillStyle = '#8d6e63';
        ctx.fillRect(x + 4, y + 2, TILE_SIZE - 8, 2);
        ctx.fillRect(x + 4, y + TILE_SIZE - 4, TILE_SIZE - 8, 2);
        ctx.fillStyle = '#ffc107';
        ctx.fillRect(x + TILE_SIZE - 6, y + 7, 2, 2);
    }
};

