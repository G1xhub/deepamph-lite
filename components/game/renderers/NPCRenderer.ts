// NPC rendering module
import { NPC } from '../../../types';
import { isInViewport } from '../physics';

/**
 * Draw all NPCs with viewport culling
 */
export const drawNPCs = (
    ctx: CanvasRenderingContext2D,
    npcs: NPC[],
    cameraX: number,
    cameraY: number,
    viewWidth: number,
    viewHeight: number
): void => {
    npcs.forEach(npc => {
        // Viewport culling
        if (!isInViewport(npc.x, npc.y, 16, 32, cameraX, cameraY, viewWidth, viewHeight)) {
            return;
        }

        const nx = Math.floor(npc.x - cameraX);
        const ny = Math.floor(npc.y - cameraY);

        drawNPC(ctx, npc, nx, ny);
    });
};

/**
 * Draw a single NPC
 */
const drawNPC = (ctx: CanvasRenderingContext2D, npc: NPC, nx: number, ny: number): void => {
    ctx.save();
    
    if (!npc.facingRight) {
        ctx.translate(nx + 8, 0);
        ctx.scale(-1, 1);
        ctx.translate(-nx - 8, 0);
    }

    switch (npc.type) {
        case 'merchant':
            // Merchant: Green robes
            ctx.fillStyle = '#2e7d32';
            ctx.fillRect(nx, ny, 16, 20);
            ctx.fillStyle = '#1b5e20';
            ctx.fillRect(nx, ny, 16, 4);
            // Head
            ctx.fillStyle = '#ffdbac';
            ctx.fillRect(nx + 2, ny - 6, 12, 10);
            // Hat
            ctx.fillStyle = '#4caf50';
            ctx.fillRect(nx, ny - 8, 16, 4);
            break;
        case 'blacksmith':
            // Blacksmith: Brown apron
            ctx.fillStyle = '#5d4037';
            ctx.fillRect(nx, ny, 16, 20);
            ctx.fillStyle = '#3e2723';
            ctx.fillRect(nx, ny + 8, 16, 12);
            // Head
            ctx.fillStyle = '#ffdbac';
            ctx.fillRect(nx + 2, ny - 6, 12, 10);
            // Hammer in hand
            ctx.fillStyle = '#424242';
            ctx.fillRect(nx + 12, ny + 4, 4, 8);
            break;
        case 'alchemist':
            // Alchemist: Purple robes
            ctx.fillStyle = '#6a1b9a';
            ctx.fillRect(nx, ny, 16, 20);
            ctx.fillStyle = '#4a148c';
            ctx.fillRect(nx, ny, 16, 4);
            // Head
            ctx.fillStyle = '#ffdbac';
            ctx.fillRect(nx + 2, ny - 6, 12, 10);
            // Hood
            ctx.fillStyle = '#4a148c';
            ctx.fillRect(nx, ny - 8, 16, 6);
            // Potion in hand
            ctx.fillStyle = '#00e5ff';
            ctx.fillRect(nx + 12, ny + 6, 3, 6);
            break;
    }

    // Eyes
    ctx.fillStyle = '#000';
    ctx.fillRect(nx + 4, ny - 4, 2, 2);
    ctx.fillRect(nx + 10, ny - 4, 2, 2);

    ctx.restore();

    // Name tag
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(nx - 10, ny - 20, 36, 10);
    ctx.fillStyle = '#fff';
    ctx.font = '8px "Press Start 2P"';
    ctx.textAlign = 'center';
    ctx.fillText(npc.type.charAt(0).toUpperCase() + npc.type.slice(1), nx + 8, ny - 12);
};

