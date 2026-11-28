// Headless entity simulation: player physics and the mob/boss/npc systems.
// This module is shared by the browser client AND the standalone Node.js
// multiplayer server, so it must never import three.js, the DOM or any
// rendering code. Rendering for these entities lives in ../entities.ts.
//
// All systems are multi-player aware: AI targets the nearest of a player
// list, contact damage is delivered to the specific player that was hit,
// mobs spawn near any player and only despawn when far from ALL of them.

import { B, Mob, MobType, PlayerState, Boss, BossType, Npc } from '../types';
import { World } from '../world';
import { Lighting } from '../lighting';
import {
  GRAVITY, TERMINAL_VEL, PLAYER_SPEED, JUMP_FORCE, PLAYER_W, PLAYER_H,
  WATER_GRAVITY, WATER_MAX_FALL, SWIM_UP_V, MOB_STATS, MOB_CAP, DESPAWN_DIST, BOSS_STATS,
  MOB_KNOCKBACK_X, MOB_KNOCKBACK_Y, isSolid, WORLD_H,
} from '../constants';
import { biomeAtRatio } from '../worldgen';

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

/** Player whose center is nearest to (x, y); null when the list is empty. */
export function nearestPlayer(players: PlayerState[], x: number, y: number): { p: PlayerState; dist: number } | null {
  let best: PlayerState | null = null;
  let bestD = Infinity;
  for (const p of players) {
    const dx = p.x + PLAYER_W / 2 - x;
    const dy = p.y + PLAYER_H / 2 - y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best ? { p: best, dist: bestD } : null;
}

/** Mob under a world-space point (click combat), if any. Pure array scan. */
export function mobAt(mobs: Mob[], wx: number, wy: number, pad = 0.3): Mob | null {
  for (const m of mobs) {
    if (wx >= m.x - pad && wx <= m.x + m.w + pad && wy >= m.y - pad && wy <= m.y + m.h + pad) return m;
  }
  return null;
}

export function mobById(mobs: Mob[], id: number): Mob | null {
  return mobs.find(m => m.id === id) ?? null;
}

/** Boss under a world-space point; hitbox mirrors the boss box (size per BOSS_STATS). */
export function bossAt(bosses: Boss[], wx: number, wy: number): Boss | null {
  for (const b of bosses) {
    const S = BOSS_STATS[b.type].size ?? 3;
    if (wx >= b.x - 0.4 && wx <= b.x + S + 0.4 && wy >= b.y - 0.4 && wy <= b.y + S + 0.4) return b;
  }
  return null;
}

export function bossById(bosses: Boss[], id: number): Boss | null {
  return bosses.find(b => b.id === id) ?? null;
}

export function npcNear(npcs: Npc[], wx: number, wy: number, range = 1.6): Npc | null {
  let best: Npc | null = null;
  let bestD = range;
  for (const n of npcs) {
    const d = Math.hypot(wx - (n.x + 0.6), wy - (n.y + 1.4));
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

// ----------------------------------------------------------------------------
// Mob system
// ----------------------------------------------------------------------------
/** A bone thrown by skeletons (simulated server/local side, rendered client side).
 *  The network mirror only carries positions — life/dmg stay server-side. */
export interface MobProj {
  id: number;
  x: number; y: number;       // tile units, center
  vx: number; vy: number;     // tiles per tick
  life?: number;              // remaining ticks (sim side only)
  dmg?: number;               // damage on player hit (sim side only)
}

export class MobSystem {
  mobs: Mob[] = [];
  projs: MobProj[] = [];
  private spawnTimer = 0;
  private nextId = 1;
  private nextProjId = 1;

  /** Initial population after world gen (subset of the original's spread). */
  populate(world: World, count: number): void {
    let placed = 0;
    let guard = count * 12;
    while (placed < count && guard-- > 0) {
      const x = Math.floor(Math.random() * world.w);
      const y = Math.floor(world.h * 0.2 + Math.random() * world.h * 0.75);
      if (world.get(x, y) !== B.AIR || !isSolid(world.get(x, y + 1))) continue;
      this.mobs.push(this.makeMob(x, y, this.pickType(x, y, world)));
      placed++;
    }
  }

  private pickType(x: number, y: number, world: World): MobType {
    const depth = y / world.h;
    const night = world.time < 300 || world.time > 1100;
    const surfaceBand = y < world.h * 0.15 + 20;
    const r = Math.random();
    const biome = biomeAtRatio(x / world.w);
    if (surfaceBand) {
      if (biome === 'Snow') {
        if (!night) return r > 0.75 ? 'frostwolf' : r > 0.4 ? 'rabbit' : r > 0.2 ? 'snail' : 'firefly';
        return r > 0.5 ? 'frostwolf' : r > 0.25 ? 'zombie' : 'wolf';
      }
      if (!night) return r > 0.6 ? 'rabbit' : r > 0.3 ? 'snail' : 'firefly';
      return r > 0.66 ? 'zombie' : r > 0.33 ? 'spider' : 'wolf';
    }
    if (biome === 'Nether') {
      if (depth > 0.8) return r > 0.5 ? 'gargoyle' : r > 0.25 ? 'zombie' : 'beetle';
      return r > 0.5 ? 'gargoyle' : r > 0.25 ? 'bat' : 'skeleton';
    }
    if (depth > 0.8) return r > 0.5 ? 'skeleton' : r > 0.25 ? 'zombie' : 'beetle';
    if (depth > 0.5) return r > 0.5 ? 'spider' : r > 0.25 ? 'skeleton' : r > 0.1 ? 'slime' : 'wisp';
    return r > 0.5 ? 'bat' : r > 0.25 ? 'snail' : r > 0.1 ? 'slime' : 'wisp';
  }

  private makeMob(x: number, y: number, type: MobType): Mob {
    const s = MOB_STATS[type];
    // depth scaling: mobs deep down are tankier (elite feel without new types)
    const depth = y / WORLD_H;
    const hpMul = depth > 0.85 ? 2.2 : depth > 0.7 ? 1.5 : 1;
    return {
      id: this.nextId++,
      x: x + (1 - s.w) / 2, y: y + 1 - s.h,
      vx: 0, vy: 0, w: s.w, h: s.h, type,
      hp: Math.round(s.hp * hpMul), facing: Math.random() > 0.5, hurtTimer: 0, attackCd: 0, fuse: 0,
      elite: hpMul > 1 ? hpMul : undefined,
    };
  }

  /** Server-assigned id injection (mirror mobs keep the server's id). */
  assignId(): number { return this.nextId++; }

  update(
    world: World, players: PlayerState[], light: Lighting,
    onPlayerHit: (p: PlayerState, dmg: number, kx: number, ky: number) => void
  ): void {
    // dead players are ignored by all AI (targeting, contact, projectiles)
    const alive = players.filter(pl => pl.health > 0);
    if (alive.length === 0) return;

    // --- spawn attempts every ~1s, near a random player ---
    if (++this.spawnTimer >= 60) {
      this.spawnTimer = 0;
      const anchor = alive[Math.floor(Math.random() * alive.length)];
      const px = anchor.x + PLAYER_W / 2, py = anchor.y + PLAYER_H / 2;
      const night = world.time < 300 || world.time > 1100;
      // night pushes spawns ~2.3x more often (daytime world should feel calm)
      if (this.mobs.length < MOB_CAP && Math.random() > (night ? 0.15 : 0.4)) {
        for (let tries = 0; tries < 8; tries++) {
          const x = Math.floor(px + (Math.random() - 0.5) * 90);
          const y = Math.floor(py + (Math.random() - 0.5) * 60);
          if (Math.abs(x - px) < 25 && Math.abs(y - py) < 16) continue; // not on top of the player
          if (world.get(x, y) !== B.AIR || !isSolid(world.get(x, y + 1))) continue;
          if (light.lightAt(x, y) < 0.1 && Math.random() > 0.5) continue;
          this.mobs.push(this.makeMob(x, y, this.pickType(x, y, world)));
          break;
        }
      }
    }

    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i];
      const stats = MOB_STATS[m.type];

      // nearest player drives all AI behavior (target, despawn, damage)
      const near = nearestPlayer(alive, m.x + m.w / 2, m.y + m.h / 2)!;
      const px = near.p.x + PLAYER_W / 2, py = near.p.y + PLAYER_H / 2;
      const dx = px - (m.x + m.w / 2);
      const dy = py - (m.y + m.h / 2);
      const dist = Math.sqrt(dx * dx + dy * dy) || 0.001;
      const dir = dx > 0 ? 1 : -1;

      // despawn far away from every player (keeps the active set tight)
      let farFromAll = true;
      for (const pl of alive) {
        if (Math.abs(m.x - pl.x) <= DESPAWN_DIST && Math.abs(m.y - pl.y) <= DESPAWN_DIST) {
          farFromAll = false; break;
        }
      }
      if (farFromAll) {
        this.mobs.splice(i, 1);
        continue;
      }

      if (m.hurtTimer > 0) m.hurtTimer -= 16;
      if (m.attackCd > 0) m.attackCd -= 16;

      const grounded = collideAxis(world, m.x, m.y + 0.02, m.w, m.h);

      // hunting mobs climb toward the player: step over 1-3 tile ledges
      // (only when the ledge top is open, so high walls/trees still block)
      const huntJump = (): void => {
        if (!grounded) return;
        const ah = Math.floor(m.y + m.h - 1);
        const ax = Math.floor(m.x + (dir > 0 ? m.w + 0.2 : -0.2));
        const wall1 = isSolid(world.get(ax, ah));
        if (!wall1) return;
        const wall2 = isSolid(world.get(ax, ah - 1));
        const wall3 = isSolid(world.get(ax, ah - 2));
        const air = (y: number) => !isSolid(world.get(ax, y));
        if (!wall2 && air(ah - 1) && air(ah - 2)) m.vy = -0.25;       // 1-tile step
        else if (wall2 && !wall3 && air(ah - 2) && air(ah - 3)) m.vy = -0.36;   // 2-tile wall
        else if (wall3 && air(ah - 3) && air(ah - 4)) m.vy = -0.45;   // 3-tile wall
      };

      switch (m.type) {
        case 'rabbit':
          if (grounded && Math.random() > 0.985) { m.vy = -0.175; m.vx = (Math.random() - 0.5) * 0.09; }
          m.vx *= 0.9; m.vy += GRAVITY;
          break;
        case 'bat':
          if (dist < 18) { m.vx += (dx / dist) * 0.00625; m.vy += (dy / dist) * 0.00625; }
          m.vx *= 0.95; m.vy *= 0.95;
          break;
        case 'wisp':
          // homes in on the player like a bat, drifts gently when idle
          if (dist < 20) { m.vx += (dx / dist) * 0.005; m.vy += (dy / dist) * 0.005; }
          else { m.vx += (Math.random() - 0.5) * 0.004; m.vy += (Math.random() - 0.5) * 0.004; }
          m.vx *= 0.95; m.vy *= 0.95;
          break;
        case 'gargoyle':
          // persistent flyer; every ~1.5 s it lunges straight at the target
          if (dist < 26) {
            if (m.attackCd <= 0 && dist < 9) {
              m.vx = (dx / dist) * stats.speed;
              m.vy = (dy / dist) * stats.speed;
              m.attackCd = 1500;
            } else {
              m.vx += (dx / dist) * 0.008;
              m.vy += (dy / dist) * 0.008;
            }
          }
          m.vx *= 0.94; m.vy *= 0.94;
          break;
        case 'wolf':
        case 'frostwolf': {
          if (dist < 24) {
            m.vx += (dx / dist) * 0.0094;
            huntJump();
            if (grounded && m.vy === 0 && Math.random() > 0.985) m.vy = -0.25;
          } else if (Math.abs(m.vx) < 0.03 && Math.random() > 0.95) m.vx = (Math.random() - 0.5) * 0.12;
          m.vx *= 0.92; m.vy += GRAVITY;
          break;
        }
        case 'spider':
          if (dist < 20) {
            m.vx += (dx / dist) * 0.0125;
            const ahead = Math.floor(m.x + (m.vx > 0 ? m.w + 0.2 : -0.2));
            if (isSolid(world.get(ahead, Math.floor(m.y + m.h / 2)))) m.vy = -0.125;
          } else if (Math.abs(m.vx) < 0.03 && Math.random() > 0.96) m.vx = (Math.random() - 0.5) * 0.16;
          m.vx *= 0.88; m.vy += GRAVITY * 0.8;
          break;
        case 'skeleton': {
          // ranged: hurls a bone at the player every ~2.2 s within reach
          if (dist < 20 && m.attackCd <= 0) {
            const spd = 0.14;
            this.projs.push({
              id: this.nextProjId++,
              x: m.x + m.w / 2, y: m.y + m.h / 2,
              vx: (dx / dist) * spd, vy: (dy / dist) * spd - 0.05,
              life: 150, dmg: 6,
            });
            m.attackCd = 2200;
          }
          if (dist < 26 && dist > 6) {
            m.vx += (dx / dist) * 0.005;
            huntJump();
          }
          else if (dist <= 6) m.vx -= (dx / dist) * 0.00625;
          else if (Math.abs(m.vx) < 0.03 && Math.random() > 0.97) m.vx = (Math.random() - 0.5) * 0.09;
          m.vx *= 0.93; m.vy += GRAVITY;
          break;
        }
        case 'zombie': {
          if (dist < 30) {
            m.vx += (dx / dist) * 0.0031;
            huntJump();
          }
          else if (Math.abs(m.vx) < 0.02 && Math.random() > 0.98) m.vx = (Math.random() - 0.5) * 0.06;
          m.vx *= 0.95; m.vy += GRAVITY;
          break;
        }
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
          if (dist < 11) {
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

      // contact damage — hit whichever player actually overlaps
      if (stats.damage > 0 && m.attackCd <= 0) {
        for (const pl of alive) {
          const overlaps =
            m.x < pl.x + PLAYER_W && m.x + m.w > pl.x &&
            m.y < pl.y + PLAYER_H && m.y + m.h > pl.y;
          if (overlaps) {
            m.attackCd = 900;
            onPlayerHit(pl, stats.damage, dir * 0.28, -0.12);
            break;
          }
        }
      }
    }

    // --- bone projectiles (skeleton ranged attacks) ---
    for (let i = this.projs.length - 1; i >= 0; i--) {
      const pr = this.projs[i];
      pr.x += pr.vx;
      pr.y += pr.vy;
      pr.vy += GRAVITY * 0.25;   // slight arc
      pr.life = (pr.life ?? 150) - 1;
      if ((pr.life ?? 0) <= 0 || isSolid(world.get(Math.floor(pr.x), Math.floor(pr.y)))) {
        this.projs.splice(i, 1);
        continue;
      }
      for (const pl of alive) {
        if (pr.x > pl.x && pr.x < pl.x + PLAYER_W && pr.y > pl.y && pr.y < pl.y + PLAYER_H) {
          onPlayerHit(pl, pr.dmg ?? 6, Math.sign(pr.vx) * 0.2, -0.1);
          this.projs.splice(i, 1);
          break;
        }
      }
    }
  }

  remove(mob: Mob): void {
    const i = this.mobs.indexOf(mob);
    if (i >= 0) this.mobs.splice(i, 1);
  }
}

// ----------------------------------------------------------------------------
// Bosses
// ----------------------------------------------------------------------------
export class BossSystem {
  bosses: Boss[] = [];
  private nextId = 1;

  spawn(type: BossType, tx: number, ty: number): Boss {
    const stats = BOSS_STATS[type];
    const S = stats.size ?? 3;
    const b: Boss = {
      id: this.nextId++,
      x: tx - S / 2, y: ty - S, vx: 0, vy: 0,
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

  update(
    world: World, players: PlayerState[],
    onPlayerHit: (p: PlayerState, dmg: number, kx: number, ky: number) => void
  ): void {
    const alive = players.filter(pl => pl.health > 0);
    if (alive.length === 0) return;
    for (const b of this.bosses) {
      const stats = BOSS_STATS[b.type];
      const S = stats.size ?? 3;
      const near = nearestPlayer(alive, b.x + S / 2, b.y + S / 2)!;
      const px = near.p.x + PLAYER_W / 2, py = near.p.y + PLAYER_H / 2;
      const cx = b.x + S / 2, cy = b.y + S / 2;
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
      } else if (b.type === 'nether_titan') {
        // lunges like the guardian but hops harder and recovers faster
        if (dist < 30) {
          if (b.cooldown <= 0 && dist < 6) {
            b.vx = (dx / dist) * 0.45;
            b.vy = -0.32;
            b.cooldown = 75;
          } else if (dist > 10) {
            b.vx += (dx / dist) * 0.005;
          }
        }
        b.vx *= 0.93;
        b.vy += GRAVITY * 0.75;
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
      if (collideAxis(world, b.x, b.y, S, S)) {
        b.x -= b.vx;
        b.vx = b.vx > 0 ? -0.05 : 0.05;
      }
      b.y += b.vy;
      if (collideAxis(world, b.x, b.y, S, S)) {
        if (b.vy > 0) b.y = Math.floor(b.y + S) - S - 0.001;
        else b.y = Math.floor(b.y) + 1.001;
        b.vy = 0;
      }

      // contact damage — hit whichever player actually overlaps
      if (b.touchCd <= 0) {
        for (const pl of alive) {
          const overlaps =
            b.x < pl.x + PLAYER_W && b.x + S > pl.x &&
            b.y < pl.y + PLAYER_H && b.y + S > pl.y;
          if (overlaps) {
            b.touchCd = 900;
            onPlayerHit(pl, stats.touchDmg + b.phase * 3, dir * 0.32, -0.14);
            break;
          }
        }
      }
    }
  }
}

// ----------------------------------------------------------------------------
// NPCs (villagers)
// ----------------------------------------------------------------------------
export class NpcSystem {
  npcs: Npc[] = [];

  update(world: World, players: PlayerState[]): void {
    for (const n of this.npcs) {
      n.idleTimer--;
      if (players.length > 0) {
        // face the nearest player when one is close, else idle wander
        let close: PlayerState | null = null;
        let bestD = Infinity;
        for (const p of players) {
          const d = Math.abs(p.x - n.x);
          if (d < bestD) { bestD = d; close = p; }
        }
        const px = close ? close.x + PLAYER_W / 2 : n.x + 0.6;
        const py = close ? close.y + PLAYER_H / 2 : n.y + 1.4;
        const dx = px - (n.x + 0.6);
        const dy = py - (n.y + 1.4);
        if (Math.abs(dx) < 7 && Math.abs(dy) < 5) {
          n.facing = dx > 0;
        } else if (n.idleTimer <= 0) {
          n.idleTimer = 120 + Math.floor(Math.random() * 240);
          n.facing = Math.random() > 0.5;
        }
      }
      // gentle physics so they settle on the platform
      n.x += 0;
      n.y += 2 / 16;
      if (collideAxis(world, n.x, n.y, 1.2, 2.8)) {
        n.y = Math.floor(n.y + 2.8) - 2.8 - 0.001;
      }
    }
  }
}
