// Entities: dynamic sprite batch, particles, player physics and the mob
// system (AI behaviors ported from the original, converted to tile units).
// Sprites are re-pushed every frame but that's only a few dozen quads —
// light is baked into vertex colors so no per-tile shader work is needed.

import * as THREE from 'three';
import { B, Mob, MobType, PlayerState, Boss, BossType, Npc } from './types';
import { World } from './world';
import { Lighting } from './lighting';
import { Atlas } from './atlas';
import {
  GRAVITY, TERMINAL_VEL, PLAYER_SPEED, JUMP_FORCE, PLAYER_W, PLAYER_H,
  WATER_GRAVITY, WATER_MAX_FALL, SWIM_UP_V, MOB_STATS, MOB_CAP, DESPAWN_DIST, BOSS_STATS,
  MOB_KNOCKBACK_X, MOB_KNOCKBACK_Y, isSolid,
} from './constants';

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
  private list: { x: number; y: number; vx: number; vy: number; life: number; r: number; g: number; b: number }[] = [];

  burst(x: number, y: number, hex: string, n = 6, spread = 0.25): void {
    const num = parseInt(hex.slice(1), 16);
    const r = ((num >> 16) & 255) / 255, g = ((num >> 8) & 255) / 255, b = (num & 255) / 255;
    for (let i = 0; i < n; i++) {
      this.list.push({
        x: x + Math.random(), y: y + Math.random(),
        vx: (Math.random() - 0.5) * spread * 8,
        vy: (Math.random() - 0.5) * spread * 8,
        life: 1, r, g, b,
      });
    }
    if (this.list.length > 600) this.list.splice(0, this.list.length - 600);
  }

  update(): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.x += p.vx; p.y += p.vy;
      p.vy += 0.0125;              // gravity /16
      p.life -= 0.05;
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
// Player physics
// ----------------------------------------------------------------------------
export interface InputState {
  left: boolean; right: boolean; jump: boolean; shift: boolean;
}

function collideAxis(world: World, x: number, y: number, w: number, h: number): boolean {
  const x0 = Math.floor(x), x1 = Math.floor(x + w - 1e-6);
  const y0 = Math.floor(y), y1 = Math.floor(y + h - 1e-6);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (isSolid(world.get(tx, ty))) return true;
    }
  }
  return false;
}

export function updatePlayer(
  p: PlayerState, world: World, input: InputState,
  onJump?: () => void, onStep?: () => void
): void {
  const cx = Math.floor(p.x + PLAYER_W / 2);
  const cy = Math.floor(p.y + PLAYER_H / 2);
  const inWater = world.get(cx, cy) === B.WATER;
  const inLava = world.get(cx, cy) === B.LAVA;

  let speed = PLAYER_SPEED * (1 + (p.skills.agility || 0) * 0.1);
  if (p.speedEffect > 0) speed *= 1.6;
  if (inWater) speed *= 0.5;

  if (input.left) {
    p.vx = -speed; p.facing = false;
    if (p.grounded && Math.random() > 0.92) onStep?.();
  } else if (input.right) {
    p.vx = speed; p.facing = true;
    if (p.grounded && Math.random() > 0.92) onStep?.();
  } else {
    p.vx *= inWater ? 0.9 : 0.8;
    if (Math.abs(p.vx) < 0.006) p.vx = 0;
  }

  if (input.jump) {
    if (inWater) p.vy = SWIM_UP_V;
    else if (p.grounded) { p.vy = JUMP_FORCE; p.grounded = false; onJump?.(); }
  }

  if (inWater || inLava) {
    p.vy += inLava ? GRAVITY * 0.4 : WATER_GRAVITY;
    const cap = inLava ? WATER_MAX_FALL * 0.5 : WATER_MAX_FALL;
    if (p.vy > cap) p.vy = cap;
  } else {
    p.vy += GRAVITY;
    if (p.vy > TERMINAL_VEL) p.vy = TERMINAL_VEL;
  }

  // x sweep
  p.x += p.vx;
  if (collideAxis(world, p.x, p.y, PLAYER_W, PLAYER_H)) {
    if (p.vx > 0) p.x = Math.floor(p.x + PLAYER_W) - PLAYER_W - 0.001;
    else p.x = Math.floor(p.x) + 1.001;
    p.vx = 0;
  }

  // y sweep
  p.y += p.vy;
  p.grounded = false;
  if (collideAxis(world, p.x, p.y, PLAYER_W, PLAYER_H)) {
    if (p.vy > 0) {
      p.y = Math.floor(p.y + PLAYER_H) - PLAYER_H - 0.001;
      p.grounded = true;
    } else {
      p.y = Math.floor(p.y) + 1.001;
    }
    p.vy = 0;
  }

  // world clamp + void respawn
  if (p.x < 0) p.x = 0;
  if (p.x > world.w - PLAYER_W) p.x = world.w - PLAYER_W;
  if (p.y < -40) p.y = -40;
  if (p.y > world.h + 20) {
    p.x = p.spawnX; p.y = p.spawnY; p.vx = 0; p.vy = 0;
    p.health = Math.max(1, p.health - 10);
  }
}

export function playerInWater(p: PlayerState, world: World): boolean {
  return world.get(Math.floor(p.x + PLAYER_W / 2), Math.floor(p.y + PLAYER_H / 2)) === B.WATER;
}

// ----------------------------------------------------------------------------
// Mob system
// ----------------------------------------------------------------------------
export class MobSystem {
  mobs: Mob[] = [];
  private spawnTimer = 0;

  /** Initial population after world gen (subset of the original's spread). */
  populate(world: World, count: number): void {
    let placed = 0;
    let guard = count * 12;
    while (placed < count && guard-- > 0) {
      const x = Math.floor(Math.random() * world.w);
      const y = Math.floor(world.h * 0.2 + Math.random() * world.h * 0.75);
      if (world.get(x, y) !== B.AIR || !isSolid(world.get(x, y + 1))) continue;
      this.mobs.push(this.makeMob(x, y, this.pickType(y, world)));
      placed++;
    }
  }

  private pickType(y: number, world: World): MobType {
    const depth = y / world.h;
    const night = world.time < 300 || world.time > 1100;
    const surfaceBand = y < world.h * 0.15 + 20;
    const r = Math.random();
    if (surfaceBand) {
      if (!night) return r > 0.6 ? 'rabbit' : r > 0.3 ? 'snail' : 'firefly';
      return r > 0.66 ? 'zombie' : r > 0.33 ? 'spider' : 'wolf';
    }
    if (depth > 0.8) return r > 0.5 ? 'skeleton' : r > 0.25 ? 'zombie' : 'beetle';
    if (depth > 0.5) return r > 0.5 ? 'spider' : r > 0.25 ? 'skeleton' : 'slime';
    return r > 0.5 ? 'bat' : r > 0.25 ? 'snail' : 'slime';
  }

  private makeMob(x: number, y: number, type: MobType): Mob {
    const s = MOB_STATS[type];
    return {
      x: x + (1 - s.w) / 2, y: y + 1 - s.h,
      vx: 0, vy: 0, w: s.w, h: s.h, type,
      hp: s.hp, facing: Math.random() > 0.5, hurtTimer: 0, attackCd: 0, fuse: 0,
    };
  }

  update(
    world: World, player: PlayerState, light: Lighting,
    onPlayerHit: (dmg: number, kx: number, ky: number) => void
  ): void {
    const px = player.x + PLAYER_W / 2, py = player.y + PLAYER_H / 2;

    // --- spawn attempts every ~1s ---
    if (++this.spawnTimer >= 60) {
      this.spawnTimer = 0;
      if (this.mobs.length < MOB_CAP && Math.random() > 0.4) {
        for (let tries = 0; tries < 8; tries++) {
          const x = Math.floor(px + (Math.random() - 0.5) * 90);
          const y = Math.floor(py + (Math.random() - 0.5) * 60);
          if (Math.abs(x - px) < 25 && Math.abs(y - py) < 16) continue; // not on top of the player
          if (world.get(x, y) !== B.AIR || !isSolid(world.get(x, y + 1))) continue;
          if (light.lightAt(x, y) < 0.1 && Math.random() > 0.5) continue;
          this.mobs.push(this.makeMob(x, y, this.pickType(y, world)));
          break;
        }
      }
    }

    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i];
      const stats = MOB_STATS[m.type];
      const dx = px - (m.x + m.w / 2);
      const dy = py - (m.y + m.h / 2);
      const dist = Math.sqrt(dx * dx + dy * dy) || 0.001;
      const dir = dx > 0 ? 1 : -1;

      // despawn far away (keeps the active set tight)
      if (Math.abs(m.x - px) > DESPAWN_DIST || Math.abs(m.y - py) > DESPAWN_DIST) {
        this.mobs.splice(i, 1);
        continue;
      }

      if (m.hurtTimer > 0) m.hurtTimer -= 16;
      if (m.attackCd > 0) m.attackCd -= 16;

      const grounded = collideAxis(world, m.x, m.y + 0.02, m.w, m.h);

      switch (m.type) {
        case 'rabbit':
          if (grounded && Math.random() > 0.985) { m.vy = -0.175; m.vx = (Math.random() - 0.5) * 0.09; }
          m.vx *= 0.9; m.vy += GRAVITY;
          break;
        case 'bat':
          if (dist < 18) { m.vx += (dx / dist) * 0.00625; m.vy += (dy / dist) * 0.00625; }
          m.vx *= 0.95; m.vy *= 0.95;
          break;
        case 'wolf':
          if (dist < 12.5) {
            m.vx += (dx / dist) * 0.0094;
            if (grounded && Math.random() > 0.98) m.vy = -0.25;
          } else if (Math.abs(m.vx) < 0.03 && Math.random() > 0.95) m.vx = (Math.random() - 0.5) * 0.12;
          m.vx *= 0.92; m.vy += GRAVITY;
          break;
        case 'spider':
          if (dist < 11) {
            m.vx += (dx / dist) * 0.0125;
            const ahead = Math.floor(m.x + (m.vx > 0 ? m.w + 0.2 : -0.2));
            if (isSolid(world.get(ahead, Math.floor(m.y + m.h / 2)))) m.vy = -0.125;
          } else if (Math.abs(m.vx) < 0.03 && Math.random() > 0.96) m.vx = (Math.random() - 0.5) * 0.16;
          m.vx *= 0.88; m.vy += GRAVITY * 0.8;
          break;
        case 'skeleton':
          if (dist < 15 && dist > 5) m.vx += (dx / dist) * 0.005;
          else if (dist <= 5) m.vx -= (dx / dist) * 0.00625;
          else if (Math.abs(m.vx) < 0.03 && Math.random() > 0.97) m.vx = (Math.random() - 0.5) * 0.09;
          m.vx *= 0.93; m.vy += GRAVITY;
          break;
        case 'zombie':
          if (dist < 18) m.vx += (dx / dist) * 0.0031;
          else if (Math.abs(m.vx) < 0.02 && Math.random() > 0.98) m.vx = (Math.random() - 0.5) * 0.06;
          m.vx *= 0.95; m.vy += GRAVITY;
          break;
        case 'slime':
          if (grounded && Math.random() > 0.97) {
            if (dist < 12) { m.vx = dir * 0.125; m.vy = -0.19; }
            else { m.vx = (Math.random() - 0.5) * 0.125; m.vy = -0.125; }
          }
          m.vx *= 0.9; m.vy += GRAVITY;
          break;
        case 'firefly':
          m.vx += (Math.random() - 0.5) * 0.00625;
          m.vy += (Math.random() - 0.5) * 0.00625;
          m.vx *= 0.95; m.vy *= 0.95;
          break;
        default: { // snail, crab, beetle — crawlers
          if (Math.abs(m.vx) < 0.03 && Math.random() > 0.95) m.vx = (Math.random() - 0.5) * 0.12;
          if (dist < 9) {
            m.vx += dir * 0.00625;
            const ahead = Math.floor(m.x + (m.vx > 0 ? m.w + 0.2 : -0.2));
            if (grounded && isSolid(world.get(ahead, Math.floor(m.y + m.h / 2)))) m.vy = -0.19;
          }
          m.vx *= 0.9; m.vy += GRAVITY;
          break;
        }
      }

      // clamp speed
      if (Math.abs(m.vx) > stats.speed) m.vx = stats.speed * Math.sign(m.vx);
      if (m.vx !== 0) m.facing = m.vx > 0;

      // collide x
      m.x += m.vx;
      if (collideAxis(world, m.x, m.y, m.w, m.h)) {
        m.x -= m.vx;
        m.vx = m.vx > 0 ? -0.02 : 0.02; // nudge to turn around at walls
      }
      // collide y
      m.y += m.vy;
      if (collideAxis(world, m.x, m.y, m.w, m.h)) {
        if (m.vy > 0) m.y = Math.floor(m.y + m.h) - m.h - 0.001;
        else m.y = Math.floor(m.y) + 1.001;
        m.vy = 0;
      }

      // contact damage
      const overlaps =
        m.x < player.x + PLAYER_W && m.x + m.w > player.x &&
        m.y < player.y + PLAYER_H && m.y + m.h > player.y;
      if (overlaps && stats.damage > 0 && m.attackCd <= 0) {
        m.attackCd = 900;
        onPlayerHit(stats.damage, dir * 0.28, -0.12);
      }
    }
  }

  /** Mob under a world-space point (click combat), if any. */
  mobAt(wx: number, wy: number, pad = 0.3): Mob | null {
    for (const m of this.mobs) {
      if (wx >= m.x - pad && wx <= m.x + m.w + pad && wy >= m.y - pad && wy <= m.y + m.h + pad) return m;
    }
    return null;
  }

  remove(mob: Mob): void {
    const i = this.mobs.indexOf(mob);
    if (i >= 0) this.mobs.splice(i, 1);
  }

  render(batch: SpriteBatch, light: Lighting, atlas: Atlas, dayF: number, vx0: number, vy0: number, vx1: number, vy1: number): void {
    for (const m of this.mobs) {
      if (m.x + m.w < vx0 || m.x - 2 > vx1 || m.y + m.h < vy0 || m.y - 2 > vy1) continue;
      const cx = Math.floor(m.x + m.w / 2), cy = Math.floor(m.y + m.h / 2);
      const sky = light.skyAt(cx, cy), blk = light.blockAt(cx, cy);
      let [r, g, b] = lightTint(sky, blk, dayF);
      if (m.hurtTimer > 0) { r = 1.3; g = 0.35; b = 0.35; }
      const [u0, v0, u1, v1] = atlas.mobUV(m.type);
      // sprite art is 24x32 → keep 3:4 aspect on the hitbox height
      const sh = Math.max(m.h, 0.75);
      const sw = sh * 0.75;
      const ox = m.x + m.w / 2 - sw / 2;
      const oy = m.y + m.h - sh;
      batch.push(ox, oy, sw, sh, u0, v0, u1, v1, r, g, b, 1, !m.facing);
    }
  }
}

// ----------------------------------------------------------------------------
// Bosses
// ----------------------------------------------------------------------------
export class BossSystem {
  bosses: Boss[] = [];

  spawn(type: BossType, tx: number, ty: number): Boss {
    const stats = BOSS_STATS[type];
    const b: Boss = {
      x: tx - 1.5, y: ty - 3, vx: 0, vy: 0,
      type, life: stats.hp, maxLife: stats.hp,
      cooldown: 60, phase: 0, hurtTimer: 0, touchCd: 0,
    };
    this.bosses.push(b);
    return b;
  }

  remove(b: Boss): void {
    const i = this.bosses.indexOf(b);
    if (i >= 0) this.bosses.splice(i, 1);
  }

  bossAt(wx: number, wy: number): Boss | null {
    for (const b of this.bosses) {
      if (wx >= b.x - 0.4 && wx <= b.x + 3.4 && wy >= b.y - 0.4 && wy <= b.y + 3.4) return b;
    }
    return null;
  }

  update(world: World, player: PlayerState, onPlayerHit: (dmg: number, kx: number, ky: number) => void): void {
    const px = player.x + PLAYER_W / 2, py = player.y + PLAYER_H / 2;
    for (const b of this.bosses) {
      const stats = BOSS_STATS[b.type];
      const cx = b.x + 1.5, cy = b.y + 1.5;
      const dx = px - cx, dy = py - cy;
      const dist = Math.sqrt(dx * dx + dy * dy) || 0.001;
      const dir = dx > 0 ? 1 : -1;

      if (b.hurtTimer > 0) b.hurtTimer -= 16;
      if (b.touchCd > 0) b.touchCd -= 16;
      if (b.cooldown > 0) b.cooldown -= 16;

      if (b.type === 'cave_guardian') {
        if (dist < 25) {
          if (b.cooldown <= 0 && dist < 6.5) {
            b.vx = (dx / dist) * 0.5;
            b.vy = (dy / dist) * 0.25;
            b.cooldown = 120;
          } else if (dist > 9.4) {
            b.vx += (dx / dist) * 0.0031;
          }
        }
        b.vx *= 0.95;
        b.vy += GRAVITY * 0.5;
      } else {
        if (dist < 31) {
          if (b.cooldown <= 0 && dist < 5) {
            b.vy = -0.375;
            b.vx = (dx / dist) * 0.3125;
            b.cooldown = 90;
          } else {
            b.vx += (dx / dist) * 0.00625;
          }
        }
        b.vx *= 0.92;
        b.vy += GRAVITY;
      }

      // phase (faster & more aggressive when wounded)
      const hpFrac = b.life / b.maxLife;
      if (hpFrac < 0.5 && b.phase === 0) { b.phase = 1; b.cooldown = 30; }
      else if (hpFrac < 0.25 && b.phase === 1) { b.phase = 2; b.cooldown = 20; }
      const speedMul = 1 + b.phase * 0.25;
      if (Math.abs(b.vx) > 0.5 * speedMul) b.vx = Math.sign(b.vx) * 0.5 * speedMul;

      // collide
      b.x += b.vx;
      if (collideAxis(world, b.x, b.y, 3, 3)) {
        b.x -= b.vx;
        b.vx = b.vx > 0 ? -0.05 : 0.05;
      }
      b.y += b.vy;
      if (collideAxis(world, b.x, b.y, 3, 3)) {
        if (b.vy > 0) b.y = Math.floor(b.y + 3) - 3 - 0.001;
        else b.y = Math.floor(b.y) + 1.001;
        b.vy = 0;
      }

      // contact damage
      const overlaps =
        b.x < player.x + PLAYER_W && b.x + 3 > player.x &&
        b.y < player.y + PLAYER_H && b.y + 3 > player.y;
      if (overlaps && b.touchCd <= 0) {
        b.touchCd = 900;
        onPlayerHit(stats.touchDmg + b.phase * 3, dir * 0.32, -0.14);
      }
    }
  }

  render(batch: SpriteBatch, light: Lighting, atlas: Atlas, dayF: number, vx0: number, vy0: number, vx1: number, vy1: number): void {
    for (const b of this.bosses) {
      if (b.x + 3.4 < vx0 || b.x - 1 > vx1 || b.y + 3.4 < vy0 || b.y - 1 > vy1) continue;
      const cx = Math.floor(b.x + 1.5), cy = Math.floor(b.y + 1.5);
      const sky = light.skyAt(cx, cy), blk = light.blockAt(cx, cy);
      let [r, g, b2] = lightTint(sky, blk, dayF);
      if (b.hurtTimer > 0) { r = 1.4; g = 0.4; b2 = 0.4; }
      const [u0, v0, u1, v1] = atlas.bossUV(b.type);
      batch.push(b.x - 0.2, b.y - 0.4, 3.4, 3.4, u0, v0, u1, v1, r, g, b2, 1, b.vx < 0);
    }
  }
}

// ----------------------------------------------------------------------------
// NPCs (villagers)
// ----------------------------------------------------------------------------
export class NpcSystem {
  npcs: Npc[] = [];

  update(world: World, player: PlayerState): void {
    const px = player.x + PLAYER_W / 2, py = player.y + PLAYER_H / 2;
    for (const n of this.npcs) {
      n.idleTimer--;
      const dx = px - (n.x + 0.6);
      const dy = py - (n.y + 1.4);
      if (Math.abs(dx) < 7 && Math.abs(dy) < 5) {
        n.facing = dx > 0;
      } else if (n.idleTimer <= 0) {
        n.idleTimer = 120 + Math.floor(Math.random() * 240);
        n.facing = Math.random() > 0.5;
      }
      // gentle physics so they settle on the platform
      n.x += 0;
      n.y += 2 / 16;
      if (collideAxis(world, n.x, n.y, 1.2, 2.8)) {
        n.y = Math.floor(n.y + 2.8) - 2.8 - 0.001;
      }
    }
  }

  render(batch: SpriteBatch, light: Lighting, atlas: Atlas, dayF: number, vx0: number, vy0: number, vx1: number, vy1: number): void {
    for (const n of this.npcs) {
      if (n.x + 2 < vx0 || n.x - 1 > vx1 || n.y + 3 < vy0 || n.y - 1 > vy1) continue;
      const cx = Math.floor(n.x + 0.6), cy = Math.floor(n.y + 1.4);
      const sky = light.skyAt(cx, cy), blk = light.blockAt(cx, cy);
      const [r, g, b] = lightTint(sky, blk, dayF);
      const [u0, v0, u1, v1] = atlas.npcUV(n.type);
      batch.push(n.x - 0.1, n.y, 1.4, 2.8, u0, v0, u1, v1, r, g, b, 1, !n.facing);
    }
  }

  npcNear(wx: number, wy: number, range = 1.6): Npc | null {
    let best: Npc | null = null;
    let bestD = range;
    for (const n of this.npcs) {
      const d = Math.hypot(wx - (n.x + 0.6), wy - (n.y + 1.4));
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }
}
