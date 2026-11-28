// Entity rendering for the Three.js edition. The simulation logic for these
// entities lives in sim/entities.ts (headless, shared with the game server);
// this module only contains the dynamic sprite batch, particles and the draw
// code that turns plain entity arrays into batched quads.

import * as THREE from 'three';
import { Mob, MobType, Boss, Npc, Crop } from './types';
import { Lighting } from './lighting';
import { Atlas } from './atlas';
import { MOB_STATS, BOSS_STATS } from './constants';

// re-export the headless sim for call sites that used to import them here
export { updatePlayer, playerInWater, mobAt, mobById, bossAt, bossById, npcNear, nearestPlayer, MobSystem, BossSystem, NpcSystem } from './sim/entities';
export type { InputState } from './sim/entities';

// ----------------------------------------------------------------------------
// SpriteBatch
// ----------------------------------------------------------------------------
export class SpriteBatch {
  private geom: THREE.BufferGeometry;
  private mesh: THREE.Mesh;
  private pos: Float32Array;
  private uv: Float32Array;
  private col: Float32Array;
  private capacity: number;
  private count = 0;

  constructor(scene: THREE.Scene, atlas: Atlas, capacity = 4096, z = 2) {
    this.capacity = capacity;
    this.geom = new THREE.BufferGeometry();
    this.pos = new Float32Array(capacity * 4 * 3);
    this.uv = new Float32Array(capacity * 4 * 2);
    this.col = new Float32Array(capacity * 4 * 3);
    const index = new Uint32Array(capacity * 6);
    for (let i = 0; i < capacity; i++) {
      const v = i * 4, j = i * 6;
      index[j] = v; index[j + 1] = v + 1; index[j + 2] = v + 2;
      index[j + 3] = v; index[j + 4] = v + 2; index[j + 5] = v + 3;
    }
    this.geom.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geom.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
    this.geom.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geom.setIndex(new THREE.BufferAttribute(index, 1));
    const mat = new THREE.MeshBasicMaterial({
      map: atlas.texture, vertexColors: true, transparent: true,
      depthWrite: false, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.geom, mat);
    this.mesh.frustumCulled = false;
    this.mesh.position.z = z;
    scene.add(this.mesh);
  }

  begin(): void { this.count = 0; }

  /**
   * Push one screen-aligned quad. Coordinates in tile units (y down), the
   * batch flips y internally (three.js y-up).
   */
  push(
    x: number, y: number, w: number, h: number,
    u0: number, v0: number, u1: number, v1: number,
    r: number, g: number, b: number, alpha: number, flip = false
  ): void {
    if (this.count >= this.capacity) return;
    const i = this.count++;
    // world y grows down → three-y -y is the quad's UPPER edge
    const yTop = -y, yBot = -(y + h);
    const p = i * 12, t = i * 8, c = i * 12;
    const X0 = x, X1 = x + w;
    // vertices: TL, TR, BR, BL
    this.pos[p] = X0; this.pos[p + 1] = yTop; this.pos[p + 2] = 0;
    this.pos[p + 3] = X1; this.pos[p + 4] = yTop; this.pos[p + 5] = 0;
    this.pos[p + 6] = X1; this.pos[p + 7] = yBot; this.pos[p + 8] = 0;
    this.pos[p + 9] = X0; this.pos[p + 10] = yBot; this.pos[p + 11] = 0;
    // uv (v0 = bottom, v1 = top)
    let uu0 = u0, uu1 = u1;
    if (flip) { uu0 = u1; uu1 = u0; }
    this.uv[t] = uu0; this.uv[t + 1] = v1;
    this.uv[t + 2] = uu1; this.uv[t + 3] = v1;
    this.uv[t + 4] = uu1; this.uv[t + 5] = v0;
    this.uv[t + 6] = uu0; this.uv[t + 7] = v0;
    for (let k = 0; k < 4; k++) {
      this.col[c + k * 3] = r * alpha;
      this.col[c + k * 3 + 1] = g * alpha;
      this.col[c + k * 3 + 2] = b * alpha;
    }
  }

  flush(): void {
    this.geom.setDrawRange(0, this.count * 6);
    if (this.count > 0) {
      (this.geom.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (this.geom.getAttribute('uv') as THREE.BufferAttribute).needsUpdate = true;
      (this.geom.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  dispose(): void {
    this.geom.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.parent?.remove(this.mesh);
  }
}

/** Shared light→color curve matching the terrain shader (warm block light). */
export function lightTint(sky: number, blk: number, dayF: number): [number, number, number] {
  const s = sky * dayF;
  const l = Math.max(s, blk);
  let r = l + 0.24 * blk * (1 - Math.min(s, 1));
  let g = l + 0.10 * blk * (1 - Math.min(s, 1));
  let b = l - 0.08 * blk * (1 - Math.min(s, 1));
  r = Math.min(Math.max(r, 0.06), 1.25);
  g = Math.min(Math.max(g, 0.06), 1.2);
  b = Math.min(Math.max(b, 0.06), 1.15);
  return [r, g, b];
}

// ----------------------------------------------------------------------------
// Particles
// ----------------------------------------------------------------------------
export class Particles {
  private list: { x: number; y: number; vx: number; vy: number; life: number; r: number; g: number; b: number; grav?: number; decay?: number }[] = [];

  private add(x: number, y: number, vx: number, vy: number, hex: string, grav?: number, decay?: number): void {
    const num = parseInt(hex.slice(1), 16);
    this.list.push({
      x, y, vx, vy, life: 1,
      r: ((num >> 16) & 255) / 255, g: ((num >> 8) & 255) / 255, b: (num & 255) / 255,
      grav, decay,
    });
    if (this.list.length > 600) this.list.splice(0, this.list.length - 600);
  }

  burst(x: number, y: number, hex: string, n = 6, spread = 0.25): void {
    for (let i = 0; i < n; i++) {
      this.add(x + Math.random(), y + Math.random(),
        (Math.random() - 0.5) * spread * 8, (Math.random() - 0.5) * spread * 8, hex);
    }
  }

  /** Dots flying out evenly on a circle (the level-up ring); no gravity. */
  ring(x: number, y: number, hex: string, n = 24, speed = 0.28): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.add(x, y, Math.cos(a) * speed, Math.sin(a) * speed, hex, 0, 0.028);
    }
  }

  /** Slow sparks drifting upwards. */
  sparks(x: number, y: number, hex: string, n = 14): void {
    for (let i = 0; i < n; i++) {
      this.add(x + Math.random() * 1.5 - 0.75, y + Math.random() * 2 - 1,
        (Math.random() - 0.5) * 0.1, -(0.05 + Math.random() * 0.1), hex, 0.004, 0.022);
    }
  }

  update(): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.x += p.vx; p.y += p.vy;
      p.vy += p.grav ?? 0.0125;    // gravity /16
      p.life -= p.decay ?? 0.05;
      if (p.life <= 0) this.list.splice(i, 1);
    }
  }

  render(batch: SpriteBatch, uv: [number, number, number, number]): void {
    for (const p of this.list) {
      const a = Math.min(1, p.life * 1.4);
      batch.push(p.x, p.y, 0.16, 0.16, uv[0], uv[1], uv[2], uv[3], p.r, p.g, p.b, a);
    }
  }
}

// ----------------------------------------------------------------------------
// Entity draw functions (standalone over plain arrays so they work for the
// local simulation AND the network mirror without owning the data)
// ----------------------------------------------------------------------------

/** Luminous mobs draw a pulsing halo behind the sprite (unlit so it stays
 *  visible at night). size = halo quad in tiles. */
const MOB_GLOW: Partial<Record<MobType, { r: number; g: number; b: number; a: number; size: number }>> = {
  firefly: { r: 1.0, g: 0.92, b: 0.35, a: 0.4, size: 1.8 },
  wisp: { r: 0.4, g: 0.9, b: 1.0, a: 0.45, size: 2.0 },
  bat: { r: 0.45, g: 0.3, b: 0.8, a: 0.18, size: 1.6 },
};

export function renderMobs(
  batch: SpriteBatch, mobs: Mob[], light: Lighting, atlas: Atlas, dayF: number,
  vx0: number, vy0: number, vx1: number, vy1: number,
  seen: (x: number, y: number) => boolean
): void {
  const glow = atlas.glowUV;
  const now = performance.now();
  for (const m of mobs) {
    if (m.x + m.w < vx0 || m.x - 2 > vx1 || m.y + m.h < vy0 || m.y - 2 > vy1) continue;
    const cx = Math.floor(m.x + m.w / 2), cy = Math.floor(m.y + m.h / 2);
    if (!seen(cx, cy)) continue;   // hidden inside unexplored fog
    const sky = light.skyAt(cx, cy), blk = light.blockAt(cx, cy);
    let [r, g, b] = lightTint(sky, blk, dayF);
    if (m.hurtTimer > 0) { r = 1.3; g = 0.35; b = 0.35; }
    // depth elites read bigger and carry a hot red tint so danger is visible
    const elite = m.elite ?? 1;
    if (elite > 1) { r = Math.min(1.35, r + 0.3); g *= 0.85; b *= 0.85; }
    const grow = 1 + (elite - 1) * 0.3;
    const [u0, v0, u1, v1] = atlas.mobUV(m.type);
    // sprites fill their hitbox (like the player); flying mobs draw larger
    // via MOB_STATS.vis so they stay readable against the dark backdrop
    const vis = MOB_STATS[m.type].vis;
    const sh = Math.max((vis ? vis.h : m.h) * grow, 0.7);
    const sw = Math.max((vis ? vis.w : m.w) * grow, 0.7);
    const ox = m.x + m.w / 2 - sw / 2;
    const oy = m.y + m.h - sh;
    const halo = MOB_GLOW[m.type];
    if (halo) {
      const pulse = 0.85 + 0.15 * Math.sin(now / 220);
      batch.push(
        ox - (halo.size - sw) / 2, oy - (halo.size - sh) / 2, halo.size, halo.size,
        glow[0], glow[1], glow[2], glow[3],
        halo.r, halo.g, halo.b, halo.a * pulse
      );
    }
    batch.push(ox, oy, sw, sh, u0, v0, u1, v1, r, g, b, 1, !m.facing);
  }
}

export function renderBosses(
  batch: SpriteBatch, bosses: Boss[], light: Lighting, atlas: Atlas, dayF: number,
  vx0: number, vy0: number, vx1: number, vy1: number,
  seen: (x: number, y: number) => boolean
): void {
  for (const b of bosses) {
    const S = BOSS_STATS[b.type].size ?? 3;
    if (b.x + S + 0.4 < vx0 || b.x - 1 > vx1 || b.y + S + 0.4 < vy0 || b.y - 1 > vy1) continue;
    const cx = Math.floor(b.x + S / 2), cy = Math.floor(b.y + S / 2);
    if (!seen(cx, cy)) continue;   // hidden inside unexplored fog
    const sky = light.skyAt(cx, cy), blk = light.blockAt(cx, cy);
    let [r, g, b2] = lightTint(sky, blk, dayF);
    if (b.hurtTimer > 0) { r = 1.4; g = 0.4; b2 = 0.4; }
    const [u0, v0, u1, v1] = atlas.bossUV(b.type);
    batch.push(b.x - 0.2, b.y - 0.4, S + 0.4, S + 0.4, u0, v0, u1, v1, r, g, b2, 1, b.vx < 0);
  }
}

export function renderNpcs(
  batch: SpriteBatch, npcs: Npc[], light: Lighting, atlas: Atlas, dayF: number,
  vx0: number, vy0: number, vx1: number, vy1: number,
  seen: (x: number, y: number) => boolean
): void {
  for (const n of npcs) {
    if (n.x + 2 < vx0 || n.x - 1 > vx1 || n.y + 3 < vy0 || n.y - 1 > vy1) continue;
    const cx = Math.floor(n.x + 0.6), cy = Math.floor(n.y + 1.4);
    if (!seen(cx, cy)) continue;   // hidden inside unexplored fog
    const sky = light.skyAt(cx, cy), blk = light.blockAt(cx, cy);
    const [r, g, b] = lightTint(sky, blk, dayF);
    const [u0, v0, u1, v1] = atlas.npcUV(n.type);
    batch.push(n.x - 0.1, n.y, 1.4, 2.8, u0, v0, u1, v1, r, g, b, 1, !n.facing);
  }
}

export function renderCrops(
  batch: SpriteBatch, crops: Crop[], light: Lighting, atlas: Atlas, dayF: number,
  vx0: number, vy0: number, vx1: number, vy1: number
): void {
  for (const c of crops) {
    if (c.x + 1 < vx0 || c.x > vx1 || c.y + 1 < vy0 || c.y > vy1) continue;
    const [u0, v0, u1, v1] = atlas.cropUV(c.type, c.stage);
    const sky = light.skyAt(c.x, c.y), blk = light.blockAt(c.x, c.y);
    const [r, g, b2] = lightTint(sky, blk, dayF);
    batch.push(c.x, c.y, 1, 1, u0, v0, u1, v1, r, g, b2, 1);
  }
}
