// Map image caching for minimap performance
import { World, BlockType } from '../../types';
import { BLOCK_COLORS } from '../../constants';

interface MapCache {
    canvas: HTMLCanvasElement;
    lastUpdateTime: number;
    worldWidth: number;
    worldHeight: number;
}

let mapCache: MapCache | null = null;
const MAP_UPDATE_INTERVAL = 5000; // Only regenerate every 5 seconds max

/**
 * Generate or get cached map image
 */
export const getMapImage = (world: World): HTMLCanvasElement | null => {
    const now = Date.now();

    // Check if we need to regenerate
    if (
        mapCache &&
        mapCache.worldWidth === world.width &&
        mapCache.worldHeight === world.height &&
        now - mapCache.lastUpdateTime < MAP_UPDATE_INTERVAL
    ) {
        return mapCache.canvas;
    }

    // Generate new map
    const canvas = generateMapImage(world);
    if (canvas) {
        mapCache = {
            canvas,
            lastUpdateTime: now,
            worldWidth: world.width,
            worldHeight: world.height
        };
    }

    return canvas;
};

/**
 * Generate the map image
 */
const generateMapImage = (world: World): HTMLCanvasElement | null => {
    const canvas = document.createElement('canvas');
    canvas.width = world.width;
    canvas.height = world.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const imgData = ctx.createImageData(world.width, world.height);
    const data = imgData.data;

    for (let y = 0; y < world.height; y++) {
        for (let x = 0; x < world.width; x++) {
            const idx = (y * world.width + x) * 4;
            const block = world.layers[y][x];
            const wall = world.wallLayer[y][x];

            let color = [0, 0, 0, 0]; // RGBA

            if (block !== BlockType.AIR) {
                const hex = BLOCK_COLORS[block] || '#ffffff';
                const r = parseInt(hex.substring(1, 3), 16);
                const g = parseInt(hex.substring(3, 5), 16);
                const b = parseInt(hex.substring(5, 7), 16);
                color = [r, g, b, 255];
            } else if (wall !== BlockType.AIR) {
                const hex = BLOCK_COLORS[wall] || '#ffffff';
                const r = parseInt(hex.substring(1, 3), 16);
                const g = parseInt(hex.substring(3, 5), 16);
                const b = parseInt(hex.substring(5, 7), 16);
                color = [Math.floor(r * 0.5), Math.floor(g * 0.5), Math.floor(b * 0.5), 255];
            }

            data[idx] = color[0];
            data[idx + 1] = color[1];
            data[idx + 2] = color[2];
            data[idx + 3] = color[3];
        }
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas;
};

/**
 * Force regenerate map on next request
 */
export const invalidateMapCache = (): void => {
    if (mapCache) {
        mapCache.lastUpdateTime = 0;
    }
};

/**
 * Draw minimap on canvas
 */
export const drawMiniMap = (
    ctx: CanvasRenderingContext2D,
    mapCanvas: HTMLCanvasElement | null,
    width: number,
    playerX: number,
    playerY: number,
    worldWidth: number,
    worldHeight: number,
    tileSize: number,
    showMiniMap: boolean
): void => {
    if (!showMiniMap || !mapCanvas) return;

    const mapW = 150;
    const mapH = 100;
    const padding = 10;
    const mapX = width - mapW - padding;
    const mapY = padding;

    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.strokeRect(mapX, mapY, mapW, mapH);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(mapX, mapY, mapW, mapH);

    ctx.drawImage(mapCanvas, mapX, mapY, mapW, mapH);

    const px = (playerX / (worldWidth * tileSize)) * mapW;
    const py = (playerY / (worldHeight * tileSize)) * mapH;
    ctx.fillStyle = 'red';
    ctx.fillRect(mapX + px - 2, mapY + py - 2, 4, 4);
};

/**
 * Draw full screen map
 */
export const drawFullMap = (
    ctx: CanvasRenderingContext2D,
    mapCanvas: HTMLCanvasElement | null,
    width: number,
    height: number,
    playerX: number,
    playerY: number,
    worldWidth: number,
    worldHeight: number,
    tileSize: number,
    showFullMap: boolean
): void => {
    if (!showFullMap || !mapCanvas) return;

    ctx.fillStyle = 'rgba(0,0,0,0.8)';
    ctx.fillRect(0, 0, width, height);

    const scale = Math.min(width / worldWidth, height / worldHeight) * 0.9;
    const drawW = worldWidth * scale;
    const drawH = worldHeight * scale;
    const offsetX = (width - drawW) / 2;
    const offsetY = (height - drawH) / 2;

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(mapCanvas, offsetX, offsetY, drawW, drawH);

    const px = (playerX / (worldWidth * tileSize)) * drawW;
    const py = (playerY / (worldHeight * tileSize)) * drawH;
    ctx.fillStyle = 'red';
    ctx.beginPath();
    ctx.arc(offsetX + px, offsetY + py, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'white';
    ctx.font = '20px "Press Start 2P"';
    ctx.textAlign = 'center';
    ctx.fillText("World Map", width / 2, 50);
};

