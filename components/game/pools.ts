// Object pooling for performance optimization
import { Particle, FloatingText } from '../../types';
import { Confetti } from './types';

// Pool configuration
const MAX_PARTICLES = 200;
const MAX_FLOATING_TEXTS = 50;
const MAX_CONFETTI = 200;

/**
 * Particle pool manager
 */
export class ParticlePool {
    private pool: Particle[] = [];
    private active: Particle[] = [];

    /**
     * Get a particle from the pool or create a new one
     */
    spawn(x: number, y: number, vx: number, vy: number, color: string): Particle | null {
        if (this.active.length >= MAX_PARTICLES) {
            // Recycle oldest particle
            const oldest = this.active.shift();
            if (oldest) {
                oldest.x = x;
                oldest.y = y;
                oldest.vx = vx;
                oldest.vy = vy;
                oldest.life = 1.0;
                oldest.color = color;
                this.active.push(oldest);
                return oldest;
            }
            return null;
        }

        let particle = this.pool.pop();
        if (!particle) {
            particle = { x, y, vx, vy, life: 1.0, color };
        } else {
            particle.x = x;
            particle.y = y;
            particle.vx = vx;
            particle.vy = vy;
            particle.life = 1.0;
            particle.color = color;
        }

        this.active.push(particle);
        return particle;
    }

    /**
     * Spawn multiple particles at once
     */
    spawnBurst(x: number, y: number, color: string, count: number = 5): void {
        for (let i = 0; i < count; i++) {
            this.spawn(
                x + Math.random() * 16,
                y + Math.random() * 16,
                (Math.random() - 0.5) * 4,
                (Math.random() - 0.5) * 4,
                color
            );
        }
    }

    /**
     * Update all active particles and recycle dead ones
     */
    update(): void {
        for (let i = this.active.length - 1; i >= 0; i--) {
            const p = this.active[i];
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.2;
            p.life -= 0.05;

            if (p.life <= 0) {
                this.active.splice(i, 1);
                this.pool.push(p);
            }
        }
    }

    /**
     * Get all active particles for rendering
     */
    getActive(): readonly Particle[] {
        return this.active;
    }

    /**
     * Clear all particles
     */
    clear(): void {
        this.pool.push(...this.active);
        this.active = [];
    }
}

/**
 * Floating text pool manager
 */
export class FloatingTextPool {
    private pool: FloatingText[] = [];
    private active: FloatingText[] = [];

    /**
     * Spawn a floating text
     */
    spawn(x: number, y: number, text: string, color: string = '#fff'): FloatingText | null {
        if (this.active.length >= MAX_FLOATING_TEXTS) {
            const oldest = this.active.shift();
            if (oldest) {
                oldest.x = x;
                oldest.y = y;
                oldest.text = text;
                oldest.color = color;
                oldest.life = 1.0;
                this.active.push(oldest);
                return oldest;
            }
            return null;
        }

        let ft = this.pool.pop();
        if (!ft) {
            ft = { x, y, text, color, life: 1.0 };
        } else {
            ft.x = x;
            ft.y = y;
            ft.text = text;
            ft.color = color;
            ft.life = 1.0;
        }

        this.active.push(ft);
        return ft;
    }

    /**
     * Update all floating texts
     */
    update(): void {
        for (let i = this.active.length - 1; i >= 0; i--) {
            const t = this.active[i];
            t.y -= 0.5;
            t.life -= 0.02;

            if (t.life <= 0) {
                this.active.splice(i, 1);
                this.pool.push(t);
            }
        }
    }

    /**
     * Get all active floating texts
     */
    getActive(): readonly FloatingText[] {
        return this.active;
    }

    /**
     * Clear all floating texts
     */
    clear(): void {
        this.pool.push(...this.active);
        this.active = [];
    }
}

/**
 * Confetti pool manager
 */
export class ConfettiPool {
    private pool: Confetti[] = [];
    private active: Confetti[] = [];

    /**
     * Trigger a confetti burst
     */
    trigger(width: number): void {
        const colors = ['#f87171', '#fbbf24', '#34d399', '#60a5fa', '#a78bfa'];

        for (let i = 0; i < 150; i++) {
            if (this.active.length >= MAX_CONFETTI) break;

            let confetti = this.pool.pop();
            if (!confetti) {
                confetti = {
                    x: Math.random() * width,
                    y: -Math.random() * 500 - 10,
                    speed: 2 + Math.random() * 5,
                    color: colors[Math.floor(Math.random() * colors.length)],
                    sway: Math.random() * 0.1,
                    swayOffset: Math.random() * Math.PI * 2
                };
            } else {
                confetti.x = Math.random() * width;
                confetti.y = -Math.random() * 500 - 10;
                confetti.speed = 2 + Math.random() * 5;
                confetti.color = colors[Math.floor(Math.random() * colors.length)];
                confetti.sway = Math.random() * 0.1;
                confetti.swayOffset = Math.random() * Math.PI * 2;
            }

            this.active.push(confetti);
        }
    }

    /**
     * Update all confetti
     */
    update(canvasHeight: number): void {
        for (let i = this.active.length - 1; i >= 0; i--) {
            const c = this.active[i];
            c.y += c.speed;
            c.x += Math.sin(c.y * 0.05 + c.swayOffset) * 2;

            if (c.y > canvasHeight) {
                this.active.splice(i, 1);
                this.pool.push(c);
            }
        }
    }

    /**
     * Get all active confetti
     */
    getActive(): readonly Confetti[] {
        return this.active;
    }

    /**
     * Clear all confetti
     */
    clear(): void {
        this.pool.push(...this.active);
        this.active = [];
    }
}

/**
 * Create all pools - singleton pattern
 */
let particlePool: ParticlePool | null = null;
let floatingTextPool: FloatingTextPool | null = null;
let confettiPool: ConfettiPool | null = null;

export const getParticlePool = (): ParticlePool => {
    if (!particlePool) particlePool = new ParticlePool();
    return particlePool;
};

export const getFloatingTextPool = (): FloatingTextPool => {
    if (!floatingTextPool) floatingTextPool = new FloatingTextPool();
    return floatingTextPool;
};

export const getConfettiPool = (): ConfettiPool => {
    if (!confettiPool) confettiPool = new ConfettiPool();
    return confettiPool;
};

