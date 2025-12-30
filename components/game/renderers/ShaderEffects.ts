// Shader-ähnliche Effekte für Canvas 2D
// Simuliert moderne Grafik-Effekte ohne WebGL

import { World } from '../../../types';

/**
 * Post-Processing Pipeline für verbesserte Grafik
 */
export class ShaderPipeline {
    private offscreenCanvas: HTMLCanvasElement;
    private offscreenCtx: CanvasRenderingContext2D;
    private tempCanvas: HTMLCanvasElement;
    private tempCtx: CanvasRenderingContext2D;
    
    constructor(width: number, height: number) {
        this.offscreenCanvas = document.createElement('canvas');
        this.offscreenCanvas.width = width;
        this.offscreenCanvas.height = height;
        this.offscreenCtx = this.offscreenCanvas.getContext('2d', { alpha: true })!;
        
        this.tempCanvas = document.createElement('canvas');
        this.tempCanvas.width = width;
        this.tempCanvas.height = height;
        this.tempCtx = this.tempCanvas.getContext('2d', { alpha: true })!;
    }
    
    resize(width: number, height: number) {
        this.offscreenCanvas.width = width;
        this.offscreenCanvas.height = height;
        this.tempCanvas.width = width;
        this.tempCanvas.height = height;
    }
    
    /**
     * Beginnt das Rendering auf dem Offscreen-Canvas
     */
    begin(): CanvasRenderingContext2D {
        this.offscreenCtx.clearRect(0, 0, this.offscreenCanvas.width, this.offscreenCanvas.height);
        return this.offscreenCtx;
    }
    
    /**
     * Wendet alle Post-Processing-Effekte an und rendert auf den Ziel-Canvas
     */
    end(
        targetCtx: CanvasRenderingContext2D,
        world: World,
        enableBloom: boolean = true,
        enableVignette: boolean = true,
        enableColorGrading: boolean = true
    ): void {
        // 1. Bloom-Effekt (Glow)
        if (enableBloom) {
            this.applyBloom(this.offscreenCtx, this.tempCtx);
        }
        
        // 2. Color Grading (Atmosphäre)
        if (enableColorGrading) {
            this.applyColorGrading(this.offscreenCtx, world);
        }
        
        // 3. Vignette (Dunkle Ränder)
        if (enableVignette) {
            this.applyVignette(this.offscreenCtx);
        }
        
        // Finales Rendering
        targetCtx.drawImage(this.offscreenCanvas, 0, 0);
    }
    
    /**
     * Bloom-Effekt: Erzeugt einen Glow um helle Bereiche
     */
    private applyBloom(sourceCtx: CanvasRenderingContext2D, tempCtx: CanvasRenderingContext2D): void {
        const width = sourceCtx.canvas.width;
        const height = sourceCtx.canvas.height;
        
        // Kopiere das Original
        tempCtx.clearRect(0, 0, width, height);
        tempCtx.drawImage(sourceCtx.canvas, 0, 0);
        
        // Extrahiere helle Bereiche
        const imageData = tempCtx.getImageData(0, 0, width, height);
        const data = imageData.data;
        
        for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const brightness = (r + g + b) / 3;
            
            // Nur sehr helle Bereiche behalten
            if (brightness > 200) {
                const factor = (brightness - 200) / 55; // 0-1 für 200-255
                data[i] = Math.min(255, r * (1 + factor * 0.5));
                data[i + 1] = Math.min(255, g * (1 + factor * 0.5));
                data[i + 2] = Math.min(255, b * (1 + factor * 0.5));
            } else {
                data[i] = 0;
                data[i + 1] = 0;
                data[i + 2] = 0;
            }
        }
        
        tempCtx.putImageData(imageData, 0, 0);
        
        // Blur-Effekt (mehrfach für weichen Glow)
        this.applyGaussianBlur(tempCtx, 3);
        this.applyGaussianBlur(tempCtx, 2);
        
        // Kombiniere mit Original (Screen Blend Mode)
        sourceCtx.save();
        sourceCtx.globalCompositeOperation = 'screen';
        sourceCtx.globalAlpha = 0.4;
        sourceCtx.drawImage(tempCtx.canvas, 0, 0);
        sourceCtx.restore();
    }
    
    /**
     * Gaussian Blur (vereinfacht)
     */
    private applyGaussianBlur(ctx: CanvasRenderingContext2D, radius: number): void {
        ctx.filter = `blur(${radius}px)`;
        const temp = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.putImageData(temp, 0, 0);
        ctx.filter = 'none';
    }
    
    /**
     * Color Grading basierend auf Tageszeit
     */
    private applyColorGrading(ctx: CanvasRenderingContext2D, world: World): void {
        const { time } = world;
        let rMult = 1.0, gMult = 1.0, bMult = 1.0;
        let contrast = 1.0;
        let saturation = 1.0;
        
        if (time >= 300 && time < 1100) {
            if (time < 420) {
                // Sonnenaufgang - warme, rötliche Töne
                const p = (time - 300) / 120;
                rMult = 1.0 + p * 0.2;
                gMult = 1.0 + p * 0.1;
                bMult = 1.0 - p * 0.1;
                saturation = 1.0 + p * 0.2;
            } else if (time > 1020) {
                // Sonnenuntergang - sehr warme, orange Töne
                const p = (time - 1020) / 120;
                rMult = 1.0 + p * 0.3;
                gMult = 1.0 + p * 0.15;
                bMult = 1.0 - p * 0.2;
                saturation = 1.0 + p * 0.3;
            } else {
                // Tag - leicht kühle, klare Töne
                rMult = 1.0;
                gMult = 1.0;
                bMult = 1.05;
                contrast = 1.05;
                saturation = 1.1;
            }
        } else {
            // Nacht - kühle, bläuliche Töne, weniger Sättigung
            rMult = 0.7;
            gMult = 0.75;
            bMult = 0.9;
            contrast = 0.9;
            saturation = 0.7;
        }
        
        // Wende Color Grading an
        const imageData = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
        const data = imageData.data;
        
        for (let i = 0; i < data.length; i += 4) {
            let r = data[i];
            let g = data[i + 1];
            let b = data[i + 2];
            
            // Sättigung
            const gray = (r + g + b) / 3;
            r = gray + (r - gray) * saturation;
            g = gray + (g - gray) * saturation;
            b = gray + (b - gray) * saturation;
            
            // Color Multiplier
            r *= rMult;
            g *= gMult;
            b *= bMult;
            
            // Kontrast
            r = ((r / 255 - 0.5) * contrast + 0.5) * 255;
            g = ((g / 255 - 0.5) * contrast + 0.5) * 255;
            b = ((b / 255 - 0.5) * contrast + 0.5) * 255;
            
            data[i] = Math.max(0, Math.min(255, r));
            data[i + 1] = Math.max(0, Math.min(255, g));
            data[i + 2] = Math.max(0, Math.min(255, b));
        }
        
        ctx.putImageData(imageData, 0, 0);
    }
    
    /**
     * Vignette-Effekt: Dunkle Ränder für Fokus
     */
    private applyVignette(ctx: CanvasRenderingContext2D): void {
        const width = ctx.canvas.width;
        const height = ctx.canvas.height;
        const centerX = width / 2;
        const centerY = height / 2;
        const maxDist = Math.sqrt(centerX * centerX + centerY * centerY);
        
        const gradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, maxDist);
        gradient.addColorStop(0, 'rgba(0, 0, 0, 0)');
        gradient.addColorStop(0.7, 'rgba(0, 0, 0, 0)');
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0.3)');
        
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);
    }
}

/**
 * Ambient Occlusion: Simuliert weiche Schatten in Ecken
 */
export const applyAmbientOcclusion = (
    ctx: CanvasRenderingContext2D,
    world: World,
    cameraX: number,
    cameraY: number,
    viewWidth: number,
    viewHeight: number
): void => {
    const TILE_SIZE = 16;
    const startX = Math.floor(cameraX / TILE_SIZE);
    const startY = Math.floor(cameraY / TILE_SIZE);
    const endX = Math.ceil((cameraX + viewWidth) / TILE_SIZE);
    const endY = Math.ceil((cameraY + viewHeight) / TILE_SIZE);
    
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.15;
    
    for (let wy = startY; wy < endY; wy++) {
        for (let wx = startX; wx < endX; wx++) {
            if (wy < 0 || wy >= world.height || wx < 0 || wx >= world.width) continue;
            
            const block = world.layers[wy]?.[wx];
            if (!block || block === 0) continue; // AIR
            
            const screenX = wx * TILE_SIZE - cameraX;
            const screenY = wy * TILE_SIZE - cameraY;
            
            // Prüfe Nachbarn für AO
            const left = wx > 0 && world.layers[wy]?.[wx - 1] !== 0;
            const right = wx < world.width - 1 && world.layers[wy]?.[wx + 1] !== 0;
            const top = wy > 0 && world.layers[wy - 1]?.[wx] !== 0;
            const bottom = wy < world.height - 1 && world.layers[wy + 1]?.[wx] !== 0;
            
            // Ecken sind dunkler
            if (top && left) {
                ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
                ctx.fillRect(screenX, screenY, 4, 4);
            }
            if (top && right) {
                ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
                ctx.fillRect(screenX + TILE_SIZE - 4, screenY, 4, 4);
            }
            if (bottom && left) {
                ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
                ctx.fillRect(screenX, screenY + TILE_SIZE - 4, 4, 4);
            }
            if (bottom && right) {
                ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
                ctx.fillRect(screenX + TILE_SIZE - 4, screenY + TILE_SIZE - 4, 4, 4);
            }
        }
    }
    
    ctx.restore();
};

/**
 * Erzeugt einen Normal-Map-ähnlichen Beleuchtungseffekt
 */
export const applyNormalMapLighting = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    lightDirX: number,
    lightDirY: number,
    intensity: number = 0.3
): void => {
    // Simuliere 3D-Bevel durch Gradienten
    const gradient = ctx.createLinearGradient(
        x, y,
        x + lightDirX * width, y + lightDirY * height
    );
    
    const light = Math.max(0, Math.min(1, intensity));
    const dark = Math.max(0, Math.min(1, -intensity));
    
    gradient.addColorStop(0, `rgba(255, 255, 255, ${light})`);
    gradient.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
    gradient.addColorStop(1, `rgba(0, 0, 0, ${-dark})`);
    
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, width, height);
    ctx.restore();
};

/**
 * Erzeugt weiche Schatten für Objekte
 */
export const drawSoftShadow = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    offsetX: number = 2,
    offsetY: number = 2,
    blur: number = 4,
    opacity: number = 0.3
): void => {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, ' + opacity + ')';
    ctx.shadowBlur = blur;
    ctx.shadowOffsetX = offsetX;
    ctx.shadowOffsetY = offsetY;
    ctx.fillStyle = 'rgba(0, 0, 0, 0)';
    ctx.fillRect(x, y, width, height);
    ctx.restore();
};

/**
 * Erzeugt einen Glow-Effekt um ein Objekt
 */
export const drawGlow = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    color: string,
    radius: number,
    intensity: number = 0.5
): void => {
    const centerX = x + width / 2;
    const centerY = y + height / 2;
    
    const gradient = ctx.createRadialGradient(
        centerX, centerY, 0,
        centerX, centerY, radius
    );
    
    const rgba = hexToRgba(color, intensity);
    gradient.addColorStop(0, rgba);
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = gradient;
    ctx.fillRect(x - radius, y - radius, width + radius * 2, height + radius * 2);
    ctx.restore();
};

/**
 * Hilfsfunktion: Hex zu RGBA
 */
const hexToRgba = (hex: string, alpha: number): string => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

