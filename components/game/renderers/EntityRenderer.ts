// Entity (Mob/Boss/Player/NPC) rendering module
import { Player, Mob, Boss, NPC, Item, ItemType, BlockType } from '../../../types';
import { TILE_SIZE, BLOCK_COLORS, getItemDef } from '../../../constants';
import { isInViewport } from '../physics';
import { getFireFlicker } from './BlockRenderer';

/**
 * Draw all mobs with viewport culling
 */
export const drawMobs = (
    ctx: CanvasRenderingContext2D,
    mobs: Mob[],
    cameraX: number,
    cameraY: number,
    viewWidth: number,
    viewHeight: number
): void => {
    mobs.forEach(mob => {
        // Viewport culling
        if (!isInViewport(mob.x, mob.y, 16, 16, cameraX, cameraY, viewWidth, viewHeight)) {
            return;
        }

        const mx = Math.floor(mob.x - cameraX);
        const my = Math.floor(mob.y - cameraY);

        drawMob(ctx, mob, mx, my);
    });
};

/**
 * Draw a single mob
 */
const drawMob = (ctx: CanvasRenderingContext2D, mob: Mob, mx: number, my: number): void => {
    switch (mob.type) {
        case 'firefly':
            const brightness = Math.sin(Date.now() / 100 + mob.x) * 0.3 + 0.7;
            ctx.fillStyle = `rgba(144, 238, 144, ${brightness})`;
            ctx.beginPath();
            ctx.arc(mx + 4, my + 4, 4, 0, Math.PI * 2);
            ctx.fill();
            break;

        case 'bat':
            ctx.fillStyle = '#424242';
            ctx.fillRect(mx, my + 4, 12, 6);
            ctx.fillRect(mx - 4, my + 6, 4, 2);
            ctx.fillRect(mx + 12, my + 6, 4, 2);
            ctx.fillStyle = '#ff0000';
            ctx.fillRect(mx + 2, my + 4, 2, 2);
            ctx.fillRect(mx + 8, my + 4, 2, 2);
            break;

        case 'rabbit':
            ctx.fillStyle = '#a1887f';
            ctx.fillRect(mx + 2, my, 8, 10);
            ctx.fillRect(mx + 3, my - 5, 2, 5);
            ctx.fillRect(mx + 7, my - 5, 2, 5);
            ctx.fillStyle = '#fff';
            ctx.fillRect(mx + 8, my + 8, 4, 4);
            break;

        case 'crab':
            ctx.fillStyle = '#ef5350';
            ctx.fillRect(mx, my + 6, 14, 6);
            ctx.fillRect(mx - 4, my + 8, 4, 2);
            ctx.fillRect(mx + 14, my + 8, 4, 2);
            ctx.fillStyle = '#212121';
            ctx.fillRect(mx + 2, my + 6, 2, 2);
            ctx.fillRect(mx + 10, my + 6, 2, 2);
            break;

        case 'snail':
            ctx.fillStyle = '#ba68c8';
            ctx.fillRect(mx + 2, my, 8, 8);
            ctx.fillStyle = '#f3e5f5';
            ctx.fillRect(mx, my + 8, 12, 4);
            break;

        case 'beetle':
            ctx.fillStyle = '#ff5722';
            ctx.fillRect(mx, my + 4, 10, 6);
            ctx.fillStyle = '#ffeb3b';
            ctx.fillRect(mx + 2, my + 2, 2, 2);
            break;

        case 'wolf':
            ctx.fillStyle = '#616161';
            ctx.fillRect(mx + 2, my + 4, 10, 8);
            ctx.fillStyle = '#424242';
            ctx.fillRect(mx + (mob.vx > 0 ? 8 : 0), my + 2, 6, 6);
            ctx.fillStyle = '#ff0000';
            ctx.fillRect(mx + (mob.vx > 0 ? 10 : 2), my + 4, 1, 1);
            ctx.fillRect(mx + (mob.vx > 0 ? 12 : 4), my + 4, 1, 1);
            break;

        case 'spider':
            ctx.fillStyle = '#424242';
            ctx.fillRect(mx + 2, my + 4, 8, 6);
            ctx.fillStyle = '#212121';
            ctx.fillRect(mx - 2, my + 6, 2, 4);
            ctx.fillRect(mx + 12, my + 6, 2, 4);
            ctx.fillRect(mx - 1, my + 8, 2, 3);
            ctx.fillRect(mx + 11, my + 8, 2, 3);
            ctx.fillStyle = '#ff0000';
            ctx.fillRect(mx + 3, my + 4, 1, 1);
            ctx.fillRect(mx + 6, my + 4, 1, 1);
            break;

        case 'skeleton':
            ctx.fillStyle = '#f5f5f5';
            ctx.fillRect(mx + 2, my + 2, 10, 12);
            ctx.fillStyle = '#424242';
            ctx.fillRect(mx + 4, my, 6, 6);
            ctx.fillStyle = '#000000';
            ctx.fillRect(mx + 5, my + 2, 1, 1);
            ctx.fillRect(mx + 8, my + 2, 1, 1);
            break;

        case 'zombie':
            ctx.fillStyle = '#4caf50';
            ctx.fillRect(mx + 2, my + 4, 10, 10);
            ctx.fillStyle = '#388e3c';
            ctx.fillRect(mx + 3, my + 2, 8, 6);
            ctx.fillStyle = '#000000';
            ctx.fillRect(mx + 5, my + 4, 1, 1);
            ctx.fillRect(mx + 8, my + 4, 1, 1);
            break;
    }
};

/**
 * Draw all bosses with viewport culling
 */
export const drawBosses = (
    ctx: CanvasRenderingContext2D,
    bosses: Boss[],
    cameraX: number,
    cameraY: number,
    viewWidth: number,
    viewHeight: number
): void => {
    bosses.forEach(boss => {
        // Viewport culling (bosses are larger)
        if (!isInViewport(boss.x, boss.y, 64, 64, cameraX, cameraY, viewWidth, viewHeight)) {
            return;
        }

        const bx = Math.floor(boss.x - cameraX);
        const by = Math.floor(boss.y - cameraY);

        drawBoss(ctx, boss, bx, by);
    });
};

/**
 * Draw a single boss
 */
const drawBoss = (ctx: CanvasRenderingContext2D, boss: Boss, bx: number, by: number): void => {
    if (boss.type === 'cave_guardian') {
        // Giant crystal golem
        ctx.fillStyle = '#00695c';
        ctx.fillRect(bx, by, 32, 32);
        
        // Crystal formations
        ctx.fillStyle = '#00e5ff';
        ctx.fillRect(bx + 8, by - 8, 4, 8);
        ctx.fillRect(bx + 16, by - 12, 4, 12);
        ctx.fillRect(bx + 22, by - 6, 4, 6);
        
        // Eyes
        const pulse = Math.sin(Date.now() / 100) * 0.3 + 0.7;
        ctx.fillStyle = `rgba(0, 229, 255, ${pulse})`;
        ctx.fillRect(bx + 8, by + 10, 6, 4);
        ctx.fillRect(bx + 18, by + 10, 6, 4);
        
        // Phase indicators
        if (boss.phase >= 1) {
            ctx.fillStyle = '#ff5722';
            ctx.fillRect(bx + 4, by + 24, 24, 2);
        }
        if (boss.phase >= 2) {
            ctx.fillStyle = '#ff5722';
            ctx.fillRect(bx + 4, by + 28, 24, 2);
        }
    } else if (boss.type === 'forest_king') {
        // Giant tree spirit
        ctx.fillStyle = '#33691e';
        ctx.fillRect(bx, by + 8, 28, 24);
        
        // Crown of leaves
        ctx.fillStyle = '#4caf50';
        ctx.fillRect(bx + 2, by, 24, 10);
        ctx.fillRect(bx + 6, by - 6, 16, 6);
        
        // Eyes
        ctx.fillStyle = '#ffeb3b';
        ctx.fillRect(bx + 6, by + 14, 4, 4);
        ctx.fillRect(bx + 18, by + 14, 4, 4);
        
        // Arms/Branches
        ctx.fillStyle = '#5d4037';
        ctx.fillRect(bx - 8, by + 12, 8, 4);
        ctx.fillRect(bx + 28, by + 12, 8, 4);
    }
};

/**
 * Draw the player character
 */
export const drawPlayer = (
    ctx: CanvasRenderingContext2D,
    player: Player,
    cameraX: number,
    cameraY: number,
    activeItem: Item | null,
    lastSwingTime: number
): void => {
    const screenX = Math.floor(player.x - cameraX);
    const screenY = Math.floor(player.y - cameraY);
    const centerX = screenX + player.width / 2;
    const centerY = screenY + player.height / 2;

    // Calculate Swing Animation
    const swingDuration = 200;
    const timeSinceSwing = lastSwingTime ? Date.now() - lastSwingTime : 1000;
    let swingRotation = 0;

    if (timeSinceSwing < swingDuration) {
        const progress = timeSinceSwing / swingDuration;
        const startAngle = -Math.PI / 2.5;
        const endAngle = Math.PI / 3;
        const p = 1 - Math.pow(1 - progress, 3);
        swingRotation = startAngle + (endAngle - startAngle) * p;
    }

    ctx.save();
    ctx.translate(centerX, centerY);

    // Player Light Emission
    if (activeItem && getItemDef(activeItem.id as number).emission) {
        drawPlayerGlow(ctx, activeItem);
    }

    if (!player.facingRight) ctx.scale(-1, 1);

    // Draw player body
    drawPlayerBody(ctx, player);

    // Draw arm with tool
    drawPlayerArm(ctx, player, activeItem, swingRotation, timeSinceSwing, swingDuration);

    ctx.restore();
};

const drawPlayerGlow = (ctx: CanvasRenderingContext2D, activeItem: Item): void => {
    const time = Date.now() / 1000;
    const flicker = getFireFlicker(time, 0);
    const radius = 90 * flicker;
    const grad = ctx.createRadialGradient(0, 0, 5, 0, 0, radius);

    if (activeItem.id === BlockType.GLOW_TULIP) {
        grad.addColorStop(0, "rgba(100, 255, 255, 0.4)");
        grad.addColorStop(1, "rgba(0, 100, 255, 0)");
    } else {
        grad.addColorStop(0, "rgba(255, 200, 100, 0.4)");
        grad.addColorStop(1, "rgba(255, 100, 0, 0)");
    }

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
};

const drawPlayerBody = (ctx: CanvasRenderingContext2D, player: Player): void => {
    const skinColor = '#ffdbac';
    const skinShadow = '#e0b084';
    const shirtColor = player.equipment.body ? BLOCK_COLORS[player.equipment.body.id as number] : '#b71c1c';
    const shirtShadow = player.equipment.body ? '#555' : '#7f0000';
    const pantsColor = player.equipment.legs ? BLOCK_COLORS[player.equipment.legs.id as number] : '#263238';
    const pantsShadow = player.equipment.legs ? '#333' : '#10191e';
    const shoeColor = '#3e2723';
    const helmetColor = player.equipment.head ? BLOCK_COLORS[player.equipment.head.id as number] : null;
    const hairColor = '#5d4037';

    const drawLimb = (x: number, y: number, w: number, h: number, color: string, shadow: string) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = shadow;
        ctx.fillRect(x, y, 2, h);
    };

    // Back leg
    ctx.save();
    ctx.translate(0, 10);
    ctx.rotate(Math.sin(player.walkCycle) * 0.5);
    drawLimb(-4, 0, 6, 12, pantsColor, pantsShadow);
    ctx.fillStyle = shoeColor;
    ctx.fillRect(-4, 12, 6, 2);
    ctx.restore();

    // Back arm
    ctx.save();
    ctx.translate(-2, -6);
    ctx.rotate(-Math.sin(player.walkCycle) * 0.8);
    drawLimb(-3, 0, 5, 8, shirtColor, shirtShadow);
    ctx.fillStyle = skinColor;
    ctx.fillRect(-3, 8, 5, 5);
    ctx.restore();

    // Body
    drawLimb(-6, -10, 12, 20, shirtColor, shirtShadow);
    ctx.fillStyle = skinColor;
    ctx.fillRect(-2, -12, 4, 2);

    // Head
    ctx.save();
    ctx.translate(0, -12);
    ctx.fillStyle = skinColor;
    ctx.fillRect(-7, -12, 14, 14);
    ctx.fillStyle = skinShadow;
    ctx.fillRect(-7, 0, 14, 2);

    if (!helmetColor) {
        ctx.fillStyle = hairColor;
        ctx.fillRect(-8, -14, 16, 4);
        ctx.fillRect(-8, -14, 4, 14);
        ctx.fillRect(4, -14, 2, 4);
    }

    // Eye
    ctx.fillStyle = '#fff';
    ctx.fillRect(2, -8, 4, 3);
    ctx.fillStyle = '#3d5afe';
    ctx.fillRect(4, -8, 2, 3);

    if (helmetColor) {
        ctx.fillStyle = helmetColor;
        ctx.fillRect(-8, -14, 16, 6);
        ctx.fillRect(-8, -14, 6, 16);
        ctx.fillRect(4, -14, 4, 6);
    }
    ctx.restore();

    // Front leg
    ctx.save();
    ctx.translate(0, 10);
    ctx.rotate(-Math.sin(player.walkCycle) * 0.5);
    drawLimb(-4, 0, 6, 12, pantsColor, pantsShadow);
    ctx.fillStyle = shoeColor;
    ctx.fillRect(-4, 12, 6, 2);
    ctx.restore();
};

const drawPlayerArm = (
    ctx: CanvasRenderingContext2D,
    player: Player,
    activeItem: Item | null,
    swingRotation: number,
    timeSinceSwing: number,
    swingDuration: number
): void => {
    const shirtColor = player.equipment.body ? BLOCK_COLORS[player.equipment.body.id as number] : '#b71c1c';
    const shirtShadow = player.equipment.body ? '#555' : '#7f0000';
    const skinColor = '#ffdbac';

    ctx.save();
    ctx.translate(0, -6);
    let localArmAngle = player.armAngle;
    if (!player.facingRight) localArmAngle = Math.PI - localArmAngle;

    ctx.rotate(localArmAngle + swingRotation);

    // Arm
    ctx.fillStyle = shirtColor;
    ctx.fillRect(-3, -2, 6, 8);
    ctx.fillStyle = shirtShadow;
    ctx.fillRect(-3, -2, 2, 8);
    ctx.fillStyle = skinColor;
    ctx.fillRect(-3, 6, 6, 6);

    // Draw tool in hand
    if (activeItem && activeItem.count > 0) {
        drawHeldItem(ctx, activeItem, timeSinceSwing, swingDuration);
    }

    ctx.restore();
};

const drawHeldItem = (
    ctx: CanvasRenderingContext2D,
    activeItem: Item,
    timeSinceSwing: number,
    swingDuration: number
): void => {
    if (activeItem.type === ItemType.BLOCK) {
        ctx.save();
        ctx.translate(6, 4);
        ctx.rotate(-Math.PI / 4);
        ctx.fillStyle = BLOCK_COLORS[activeItem.id as number];
        ctx.fillRect(-4, -4, 8, 8);
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fillRect(-4, -4, 8, 2);
        ctx.fillRect(-4, -4, 2, 8);
        ctx.restore();
        return;
    }

    if (activeItem.type === ItemType.MATERIAL) return;

    const toolColor = BLOCK_COLORS[activeItem.id as number] || '#8d6e63';

    ctx.save();
    ctx.translate(0, 10);
    ctx.rotate(-Math.PI / 2);

    // Handle
    ctx.fillStyle = '#5d4037';
    ctx.fillRect(0, -2, 14, 4);

    ctx.fillStyle = toolColor;

    if (activeItem.name.includes("Pickaxe")) {
        ctx.beginPath();
        ctx.moveTo(10, -2);
        ctx.quadraticCurveTo(14, -10, 4, -8);
        ctx.lineTo(6, -2);
        ctx.lineTo(6, 2);
        ctx.lineTo(4, 8);
        ctx.quadraticCurveTo(14, 10, 10, 2);
        ctx.fill();
    } else if (activeItem.name.includes("Axe")) {
        ctx.fillRect(10, -6, 6, 12);
        ctx.fillStyle = '#444';
        ctx.fillRect(14, -6, 2, 12);
    } else if (activeItem.name.includes("Sword")) {
        ctx.fillStyle = toolColor;
        ctx.fillRect(4, -3, 18, 6);
        ctx.fillStyle = '#444';
        ctx.fillRect(4, -6, 4, 12);
    } else if (activeItem.id === BlockType.SHOVEL) {
        ctx.fillStyle = toolColor;
        ctx.fillRect(8, -2, 4, 12);
        ctx.fillStyle = '#444';
        ctx.fillRect(8, -4, 4, 2);
    } else if (activeItem.id === BlockType.HOE) {
        ctx.fillStyle = toolColor;
        ctx.fillRect(8, -2, 2, 10);
        ctx.fillStyle = '#444';
        ctx.fillRect(8, -4, 4, 2);
        ctx.fillRect(6, -2, 4, 2);
    } else if (activeItem.id === BlockType.BOW) {
        ctx.strokeStyle = '#5d4037';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(8, 0, 10, Math.PI * 0.5, Math.PI * 1.5);
        ctx.stroke();
        ctx.strokeStyle = '#eee';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(8, -10);
        ctx.lineTo(8, 10);
        ctx.stroke();
    } else if (activeItem.id === BlockType.FISHING_ROD) {
        // Fishing rod - line extends downward
        ctx.strokeStyle = '#8d6e63';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, 20);
        ctx.stroke();
        // Rod handle
        ctx.fillStyle = '#5d4037';
        ctx.fillRect(-2, -4, 4, 8);
        // Reel
        ctx.fillStyle = '#424242';
        ctx.fillRect(-3, -6, 6, 4);
    }

    // Slash effect
    if (timeSinceSwing < swingDuration && activeItem.type === ItemType.WEAPON) {
        ctx.save();
        ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
        ctx.beginPath();
        ctx.arc(0, 0, 28, -Math.PI / 4, Math.PI / 4);
        ctx.arc(0, 0, 20, Math.PI / 4, -Math.PI / 4, true);
        ctx.fill();
        ctx.restore();
    }

    ctx.restore();
};

