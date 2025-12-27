// Game-specific types for the modular game engine
import { World, Player, Particle, FloatingText, Cloud, Star, AppSettings } from '../../types';

export interface Confetti {
    x: number;
    y: number;
    speed: number;
    color: string;
    sway: number;
    swayOffset: number;
}

export interface GameState {
    world: World;
    player: Player;
    particles: Particle[];
    floatingTexts: FloatingText[];
    confetti: Confetti[];
    clouds: Cloud[];
    stars: Star[];
    zoom: number;
    windOffset: number;
    introAnimFinished: boolean;
}

export interface MouseState {
    x: number;
    y: number;
    leftDown: boolean;
    rightDown: boolean;
}

export interface GameRefs {
    canvas: HTMLCanvasElement | null;
    mapCanvas: HTMLCanvasElement | null;
    lastMineTime: number;
    lastSwingTime: number;
    lastValidPos: { x: number; y: number } | null;
    frameCounter: number;
    lightingCache: LightingCache | null;
}

export interface LightingCache {
    lightMap: Float32Array;
    startX: number;
    startY: number;
    width: number;
    height: number;
    cameraX: number;
    cameraY: number;
    timestamp: number;
}

export interface RenderContext {
    ctx: CanvasRenderingContext2D;
    cameraX: number;
    cameraY: number;
    effectiveWidth: number;
    effectiveHeight: number;
    zoom: number;
    settings: AppSettings;
}

