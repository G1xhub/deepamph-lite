// The authoritative world simulation, shared by the browser game (single
// player & local co-op) and the standalone multiplayer server. Owns the
// world clock, mobs, bosses, NPCs, crops, furnaces and nature ticks; player
// objects are *mirrored* here for AI targeting but their movement itself is
// driven by the owning client/local input.
//
// This module is headless: no three.js, no DOM.

import { B, Mob, Boss, Npc, Crop, FurnaceState, PlayerState, BossType, ItemStack } from '../types';
import { World } from '../world';
import { Lighting } from '../lighting';
import { MobSystem, BossSystem, NpcSystem, MobProj } from './entities';
import { tickFurnace } from '../interaction';
import { mulberry32, placeTree, biomeAtRatio } from '../worldgen';
import { TIME_PER_TICK, DAY_LENGTH, CROP_DEFS } from '../constants';

/** One recorded tile change (server broadcasts these as tilesDiff). */
export interface WorldEdit {
  x: number;
  y: number;
  t: number;
}

/**
 * Fresh player state (used by the local game and as the server's positional
 * mirror template). Headless twin of the old Game.makePlayer().
 */
export function makePlayer(x: number, y: number): PlayerState {
  const inv: (PlayerState['inventory'][number])[] = new Array(30).fill(null);
  inv[0] = { id: B.WOOD_PICKAXE, count: 1 };
  inv[1] = { id: B.WOOD_AXE, count: 1 };
  inv[2] = { id: B.TORCH, count: 10 };
  return {
    x, y, vx: 0, vy: 0, grounded: false, facing: true,
    health: 100, maxHealth: 100, level: 1, xp: 0, xpToNextLevel: 100, shards: 0,
    inventory: inv, equipment: { head: null, body: null, legs: null },
    selectedSlot: 0,
    skills: { miningSpeed: 0, miningLuck: 0, strength: 0, defense: 0, agility: 0 },
    invulnTimer: 0, regenTimer: 0, speedEffect: 0, lightEffect: 0, mana: 50, maxMana: 50, spellIndex: 0, spellCooldown: 0,
    spawnX: x, spawnY: y,
  };
}

export interface SimEvents {
  /** Mob/boss contact damage against a specific mirrored player. */
  onPlayerHit: (p: PlayerState, dmg: number, kx: number, ky: number) => void;
  /** A boss was summoned by a placement (server broadcasts this). */
  onBossSummoned?: (type: BossType, x: number, y: number) => void;
}

/**
 * Read-only view of the simulated world that rendering and interaction code
 * consumes. Both the local `Simulation` and the online `NetMirror` satisfy
 * this shape so the rest of the game never needs to know which one is behind
 * it.
 */
export interface WorldView {
  world: World;
  lighting: Lighting;
  mobs: Mob[];
  bosses: Boss[];
  npcs: Npc[];
  crops: Crop[];
  furnaces: Map<string, FurnaceState>;
  /** skeleton bone projectiles (local sim or network mirror) */
  mobProjs: MobProj[];
}

export class Simulation implements WorldView {
  world: World;
  lighting: Lighting;
  players: PlayerState[] = [];
  crops: Crop[] = [];
  furnaces = new Map<string, FurnaceState>();

  private mobSys = new MobSystem();
  private bossSys = new BossSystem();
  private npcSys = new NpcSystem();
  private natureRng = mulberry32(12345);
  private tickCount = 0;
  private diffs: WorldEdit[] = [];
  private recording = false;
  private ev: SimEvents;

  constructor(world: World, lighting: Lighting, npcs: Npc[] = [], ev: SimEvents) {
    this.world = world;
    this.lighting = lighting;
    this.npcSys.npcs = npcs;
    this.ev = ev;
  }

  // ---------- WorldView plumbing ----------
  get mobs(): Mob[] { return this.mobSys.mobs; }
  get bosses(): Boss[] { return this.bossSys.bosses; }
  get npcs(): Npc[] { return this.npcSys.npcs; }
  get mobProjs(): MobProj[] { return this.mobSys.projs; }

  addPlayer(p: PlayerState): void { this.players.push(p); }
  removePlayer(p: PlayerState): void {
    const i = this.players.indexOf(p);
    if (i >= 0) this.players.splice(i, 1);
  }
  populate(count: number): void { this.mobSys.populate(this.world, count); }
  removeMob(m: Mob): void { this.mobSys.remove(m); }
  removeBoss(b: Boss): void { this.bossSys.remove(b); }

  /**
   * Advance one fixed 60 Hz step.
   *
   * `paused` reproduces the single-player semantics: time, crops and furnaces
   * keep running while a menu is open, mobs idle-animate without dealing
   * damage, and bosses/NPCs/nature freeze. Multiplayer modes always pass
   * `false`.
   */
  tick(paused = false): void {
    // world clock (runs even when paused, like the original)
    this.world.time += TIME_PER_TICK;
    if (this.world.time >= DAY_LENGTH) this.world.time = 0;

    // crop growth (independent of pause, like the original)
    for (const c of this.crops) {
      if (c.stage < 3) {
        c.timer++;
        if (c.timer >= CROP_DEFS[c.type].growTicks) { c.timer = 0; c.stage++; }
      }
    }

    // furnaces
    for (const [, f] of this.furnaces) tickFurnace(f, 1);

    if (!paused) {
      this.mobSys.update(this.world, this.players, this.lighting, this.ev.onPlayerHit);
      this.bossSys.update(this.world, this.players, this.ev.onPlayerHit);
      this.npcSys.update(this.world, this.players);

      // nature: saplings grow into trees (every 3rd tick, seeded rng)
      if (this.tickCount % 3 === 0) {
        for (let i = 0; i < 15; i++) {
          const x = Math.floor(this.natureRng() * this.world.w);
          const y = Math.floor(this.natureRng() * this.world.h);
          if (this.world.get(x, y) === B.SAPLING && this.natureRng() > 0.95 && this.world.get(x, y - 1) === B.AIR) {
            placeTree(this.world, x, y, this.natureRng() > 0.5 ? 'oak' : 'pine', this.natureRng);
            this.world.computeAllColumns();
            this.lighting.computeInitial();
            this.world.markRectDirty(x - 6, y - 20, x + 6, y + 1);
          }
        }
      }
    } else {
      // mobs keep idling (visual continuity) but cannot hurt a menu user
      this.mobSys.update(this.world, this.players, this.lighting, () => undefined);
    }

    this.tickCount++;
  }

  // ---------- boss summoning (placement-driven, both modes use this) ----------
  checkBossSummon(blockId: number, tx: number, ty: number): BossType | null {
    if (this.bossSys.bosses.length > 0) return null;
    if (blockId === B.CRYSTAL && ty > this.world.h * 0.6) {
      this.bossSys.spawn('cave_guardian', tx, ty - 1);
      this.ev.onBossSummoned?.('cave_guardian', tx, ty - 1);
      return 'cave_guardian';
    }
    if (blockId === B.GLOW_TULIP && ty < this.world.h * 0.3) {
      this.bossSys.spawn('forest_king', tx, ty - 1);
      this.ev.onBossSummoned?.('forest_king', tx, ty - 1);
      return 'forest_king';
    }
    if (blockId === B.HELLSTONE && biomeAtRatio(tx / this.world.w) === 'Nether') {
      this.bossSys.spawn('nether_titan', tx, ty - 1);
      this.ev.onBossSummoned?.('nether_titan', tx, ty - 1);
      return 'nether_titan';
    }
    return null;
  }

  // ---------- recording (server mode) ----------
  enableRecording(): void {
    this.recording = true;
    this.world.recorder = (x, y, t) => {
      if (this.diffs.length < 4096) this.diffs.push({ x, y, t });
    };
  }
  get isRecording(): boolean { return this.recording; }
  drainDiffs(): WorldEdit[] {
    const d = this.diffs;
    this.diffs = [];
    return d;
  }

  // ---------- validated action API (server mode) ----------
  // The server pre-validates range/feasibility and then calls these; every
  // tile mutation lands in the diff buffer when recording is enabled.

  /** Break a block. Returns the previous tile id, or -1 when not breakable. */
  breakTile(x: number, y: number): number {
    const t = this.world.getSafe(x, y);
    if (t <= 0 || t === B.BEDROCK || t === B.WATER) return -1;
    this.world.set(x, y, B.AIR);
    this.lighting.relight(x, y);
    return t;
  }

  /** Place a block id into an air/water tile. False when the target is blocked. */
  placeTile(x: number, y: number, tile: number): boolean {
    const t = this.world.getSafe(x, y);
    if (t !== B.AIR && t !== B.WATER) return false;
    this.world.set(x, y, tile);
    this.lighting.relight(x, y);
    return true;
  }

  toggleDoor(x: number, y: number): boolean {
    const t = this.world.getSafe(x, y);
    if (t !== B.DOOR_CLOSED && t !== B.DOOR_OPEN) return false;
    this.world.set(x, y, t === B.DOOR_CLOSED ? B.DOOR_OPEN : B.DOOR_CLOSED);
    this.lighting.relight(x, y);
    return true;
  }

  /** Hoe: turn grass/dirt into farmland. */
  till(x: number, y: number): boolean {
    const t = this.world.getSafe(x, y);
    if (t !== B.GRASS && t !== B.DIRT) return false;
    this.world.set(x, y, B.FARMLAND);
    this.lighting.relight(x, y);
    return true;
  }

  /** Plant a seed in the air tile above farmland. */
  plant(x: number, y: number, seedId: number): boolean {
    if (this.world.getSafe(x, y) !== B.AIR) return false;
    if (this.world.getSafe(x, y + 1) !== B.FARMLAND) return false;
    if (this.crops.some(c => c.x === x && c.y === y)) return false;
    const type = seedId === B.WHEAT_SEEDS ? B.WHEAT : seedId === B.CARROT_SEEDS ? B.CARROT : B.POTATO;
    this.crops.push({ x, y, type, stage: 0, timer: 0 });
    return true;
  }

  /** Harvest a fully grown crop; the server rolls the yield. */
  harvest(x: number, y: number): { crop: Crop; itemN: number; seedsN: number } | null {
    const idx = this.crops.findIndex(c => c.x === x && c.y === y);
    if (idx < 0) return null;
    const c = this.crops[idx];
    if (c.stage < 3) return null;
    this.crops.splice(idx, 1);
    return {
      crop: c,
      itemN: 1 + Math.floor(Math.random() * 2),
      seedsN: 1 + Math.floor(Math.random() * 2),
    };
  }

  /** Apply melee/spell damage to a mob. Returns the mob and whether it died. */
  attackMob(mobId: number, dmg: number): { mob: Mob; killed: boolean } | null {
    const m = this.mobSys.mobs.find(mm => mm.id === mobId);
    if (!m) return null;
    m.hp -= dmg;
    m.hurtTimer = 150;
    m.vx += (Math.random() > 0.5 ? 1 : -1) * 0.3;
    m.vy = -3 / 16;
    const killed = m.hp <= 0;
    if (killed) this.mobSys.remove(m);
    return { mob: m, killed };
  }

  attackBoss(bossId: number, dmg: number): { boss: Boss; killed: boolean } | null {
    const b = this.bossSys.bosses.find(bb => bb.id === bossId);
    if (!b) return null;
    b.life -= dmg;
    b.hurtTimer = 150;
    const killed = b.life <= 0;
    if (killed) this.bossSys.remove(b);
    return { boss: b, killed };
  }

  // ---------- furnaces (server mode) ----------
  getFurnace(key: string): FurnaceState {
    let f = this.furnaces.get(key);
    if (!f) {
      f = { input: null, fuel: null, output: null, progress: 0, fuelRemaining: 0, smeltTicks: 0 };
      this.furnaces.set(key, f);
    }
    return f;
  }

  /**
   * Client-authoritative slot set (the client owns inventories and computes
   * the inventory side of the swap itself; the server stores what it's told
   * so every viewer of the furnace stays in sync).
   */
  setFurnaceSlot(key: string, slot: 'input' | 'fuel' | 'output', item: ItemStack | null): boolean {
    const f = this.getFurnace(key);
    if (slot === 'input') f.input = item;
    else if (slot === 'fuel') f.fuel = item;
    else f.output = item;
    return true;
  }
}
