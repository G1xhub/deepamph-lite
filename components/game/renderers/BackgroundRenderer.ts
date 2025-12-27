// Background rendering module (sky, stars, clouds, mountains)
import { World, Cloud, Star } from '../../../types';

/**
 * Draw the complete background (sky, sun/moon, stars, clouds, mountains)
 */
export const drawBackground = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    world: World,
    cameraX: number,
    cameraY: number,
    stars: Star[],
    clouds: Cloud[]
): void => {
    const { time } = world;
    
    // Calculate sky colors based on time of day
    const { r1, g1, b1, r2, g2, b2, starOpacity } = calculateSkyColors(time);

    // Draw sky gradient
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, `rgb(${Math.floor(r1)},${Math.floor(g1)},${Math.floor(b1)})`);
    gradient.addColorStop(1, `rgb(${Math.floor(r2)},${Math.floor(g2)},${Math.floor(b2)})`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    // Draw stars at night
    if (starOpacity > 0) {
        drawStars(ctx, width, height, stars, starOpacity);
    }

    // Draw sun/moon
    drawCelestialBody(ctx, width, height, time);

    // Draw clouds
    drawClouds(ctx, clouds, time);

    // Draw mountains
    drawMountains(ctx, width, height, cameraX, time);
};

/**
 * Calculate sky colors based on time of day
 */
const calculateSkyColors = (time: number): {
    r1: number; g1: number; b1: number;
    r2: number; g2: number; b2: number;
    starOpacity: number;
} => {
    let r1: number, g1: number, b1: number;
    let r2: number, g2: number, b2: number;
    let starOpacity = 0;

    if (time >= 300 && time < 1100) {
        if (time < 420) {
            // Sunrise
            const p = (time - 300) / 120;
            r1 = 50 + p * 50; g1 = 20 + p * 150; b1 = 100 + p * 155;
            r2 = 100 + p * 155; g2 = 50 + p * 205; b2 = 50 + p * 205;
            starOpacity = 1 - p;
        } else if (time > 980) {
            // Sunset
            const p = (time - 980) / 120;
            r1 = 100 - p * 50; g1 = 170 - p * 150; b1 = 255 - p * 155;
            r2 = 255; g2 = 255 - p * 100; b2 = 255 - p * 200;
            starOpacity = p;
        } else {
            // Day
            r1 = 0; g1 = 100; b1 = 200;
            r2 = 135; g2 = 206; b2 = 235;
            starOpacity = 0;
        }
    } else {
        // Night
        r1 = 5; g1 = 5; b1 = 20;
        r2 = 15; g2 = 15; b2 = 40;
        starOpacity = 1;
    }

    return { r1, g1, b1, r2, g2, b2, starOpacity };
};

/**
 * Draw stars with twinkling effect
 */
const drawStars = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    stars: Star[],
    opacity: number
): void => {
    ctx.fillStyle = `rgba(255, 255, 255, ${opacity})`;
    const currentTime = Date.now();
    
    stars.forEach(star => {
        const flicker = Math.sin((currentTime / 200) + star.twinkleOffset) * 0.3 + 0.7;
        ctx.globalAlpha = opacity * flicker;
        ctx.beginPath();
        ctx.arc(star.x * width, star.y * height, star.size, 0, Math.PI * 2);
        ctx.fill();
    });
    ctx.globalAlpha = 1.0;
};

/**
 * Draw sun or moon based on time of day
 */
const drawCelestialBody = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    time: number
): void => {
    const cx = width / 2;
    const cy = height * 0.8;
    const orbitRadius = width * 0.45;
    const angle = ((time - 360) / 1440) * Math.PI * 2;
    const sunX = cx + Math.cos(angle) * orbitRadius;
    const sunY = cy + Math.sin(angle) * orbitRadius;

    if (sunY < height + 150) {
        const isSun = time > 300 && time < 1000;
        const color = isSun ? '#FFD700' : '#F4F6F0';
        const glowColor = isSun ? 'rgba(255, 200, 0, 0.4)' : 'rgba(200, 200, 255, 0.2)';

        ctx.shadowBlur = 40;
        ctx.shadowColor = color;

        // Glow
        const grad = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 100);
        grad.addColorStop(0, glowColor);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sunX, sunY, 100, 0, Math.PI * 2);
        ctx.fill();

        // Body
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(sunX, sunY, isSun ? 40 : 25, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
    }
};

/**
 * Draw clouds
 */
const drawClouds = (
    ctx: CanvasRenderingContext2D,
    clouds: Cloud[],
    time: number
): void => {
    const isDay = time > 300 && time < 1100;
    ctx.fillStyle = `rgba(255, 255, 255, ${isDay ? 0.6 : 0.2})`;
    
    clouds.forEach(cloud => {
        ctx.beginPath();
        ctx.ellipse(cloud.x, cloud.y, cloud.width, 30, 0, 0, Math.PI * 2);
        ctx.fill();
    });
};

/**
 * Draw parallax mountain layers
 */
const drawMountains = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cameraX: number,
    time: number
): void => {
    const isNight = time < 300 || time > 1100;

    // Far Layer (Majestic, White Peaks)
    const farColor = isNight ? '#0d1b2a' : '#283593';
    drawMountainLayer(ctx, width, height, cameraX, farColor, 0.1, 200, 150, 0.002, true);

    // Mid Layer (Rolling Hills)
    const midColor = isNight ? '#1b5e20' : '#2e7d32';
    drawMountainLayer(ctx, width, height, cameraX, midColor, 0.3, 100, 50, 0.005, false);

    // Near Layer (Detailed Silhouette)
    const nearColor = isNight ? '#004d40' : '#43a047';
    drawMountainLayer(ctx, width, height, cameraX, nearColor, 0.6, 50, 30, 0.01, false);
};

/**
 * Draw a single mountain layer with parallax
 */
const drawMountainLayer = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cameraX: number,
    color: string,
    parallaxSpeed: number,
    baseHeight: number,
    amplitude: number,
    frequency: number,
    hasSnow: boolean
): void => {
    const xOffset = cameraX * parallaxSpeed;
    const stripWidth = 4;

    for (let x = 0; x < width; x += stripWidth) {
        const worldX = xOffset + x;
        const noise = Math.sin(worldX * frequency) + Math.sin(worldX * frequency * 2.5) * 0.5;
        const h = baseHeight + (noise * amplitude);
        const mountainTopY = height - h;

        if (mountainTopY < height) {
            // Mountain Body
            ctx.fillStyle = color;
            ctx.fillRect(x, mountainTopY, stripWidth, h);

            // Snow Cap
            if (hasSnow && h > baseHeight + amplitude * 0.5) {
                const snowNoise = Math.sin(worldX * 0.05) * 10;
                ctx.fillStyle = 'white';
                ctx.fillRect(x, mountainTopY, stripWidth, (h - (baseHeight + amplitude * 0.5)) + snowNoise);
            }
        }
    }
};

/**
 * Update clouds position
 */
export const updateClouds = (clouds: Cloud[], canvasWidth: number): void => {
    clouds.forEach(c => {
        c.x += c.speed;
        if (c.x > canvasWidth + 100) {
            c.x = -150;
            c.y = Math.random() * 200;
        }
    });
};

