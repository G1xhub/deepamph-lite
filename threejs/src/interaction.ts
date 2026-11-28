// Inventory helpers, mining/placing, combat resolution, crafting and furnace
// logic. Mechanics and formulas are ported from the original GameCanvas loop.

import { B, ItemStack, PlayerState, FurnaceState } from './types';
import { World } from './world';
import { Lighting } from './lighting';
import {
  ITEM_DEFS, RECIPES, Recipe, SMELTING, FUEL_VALUES, LOOT_TABLES,
  XP_VALUES, STACK_MAX, INVENTORY_SIZE, BASE_MINING_DELAY,
  MINING_RANGE, PLACE_COOLDOWN, ATTACK_COOLDOWN, MOB_KNOCKBACK_X, MOB_KNOCKBACK_Y,
  SEED_DROPS, itemName, PLAYER_H,
} from './constants';
import { Mob } from './types';

/** Critical hits: chance of a swing, and its damage multiplier. */
export const CRIT_CHANCE = 0.1;
export const CRIT_MULT = 2;

// ---------------- inventory ----------------
export function emptySlot(): ItemStack | null { return null; }

export function addItem(inv: (ItemStack | null)[], id: number, count = 1): number {
  let remaining = count;
  for (const s of inv) {
    if (s && s.id === id && s.count < STACK_MAX) {
      const add = Math.min(STACK_MAX - s.count, remaining);
      s.count += add; remaining -= add;
      if (remaining <= 0) return 0;
    }
  }
  for (let i = 0; i < inv.length; i++) {
    if (!inv[i]) {
      const add = Math.min(STACK_MAX, remaining);
      inv[i] = { id, count: add };
      remaining -= add;
      if (remaining <= 0) return 0;
    }
  }
  return remaining;
}

export function countItem(inv: (ItemStack | null)[], id: number): number {
  let n = 0;
  for (const s of inv) if (s && s.id === id) n += s.count;
  return n;
}

export function removeItem(inv: (ItemStack | null)[], id: number, count = 1): boolean {
  if (countItem(inv, id) < count) return false;
  let remaining = count;
  for (let i = 0; i < inv.length; i++) {
    const s = inv[i];
    if (s && s.id === id) {
      const take = Math.min(s.count, remaining);
      s.count -= take; remaining -= take;
      if (s.count <= 0) inv[i] = null;
      if (remaining <= 0) return true;
    }
  }
  return false;
}

export function held(p: PlayerState): ItemStack | null {
  return p.inventory[p.selectedSlot] ?? null;
}

// ---------------- crafting ----------------
export function stationNearby(world: World, px: number, py: number, station: number): boolean {
  const cx = Math.floor(px), cy = Math.floor(py);
  for (let y = cy - 5; y <= cy + 5; y++) {
    for (let x = cx - 6; x <= cx + 6; x++) {
      if (world.get(x, y) === station) return true;
    }
  }
  return false;
}

export function canCraft(inv: (ItemStack | null)[], recipe: Recipe, world?: World, px?: number, py?: number): boolean {
  if (recipe.requiresStation && world && px !== undefined && py !== undefined) {
    if (!stationNearby(world, px, py, recipe.requiresStation)) return false;
  }
  return recipe.ingredients.every(ing => countItem(inv, ing.id) >= ing.count);
}

export function craft(inv: (ItemStack | null)[], recipe: Recipe, world?: World, px?: number, py?: number): boolean {
  if (!canCraft(inv, recipe, world, px, py)) return false;
  for (const ing of recipe.ingredients) removeItem(inv, ing.id, ing.count);
  addItem(inv, recipe.result.id, recipe.result.count);
  return true;
}

export { RECIPES };

// ---------------- furnace ----------------
export function newFurnace(x: number, y: number): FurnaceState {
  return { input: null, fuel: null, output: null, progress: 0, fuelRemaining: 0, smeltTicks: 0 };
}

export function smeltRecipeFor(id: number) {
  return SMELTING.find(r => r.input === id);
}

/** Advance one furnace by dt ticks. Returns finished output stacks. */
export function tickFurnace(f: FurnaceState, dt: number): { id: number; count: number } | null {
  const recipe = f.input ? smeltRecipeFor(f.input.id) : undefined;
  if (!recipe || !f.input) return null;
  if (f.fuelRemaining <= 0) {
    // consume a fuel item if available
    if (f.fuel && FUEL_VALUES[f.fuel.id]) {
      f.fuelRemaining = FUEL_VALUES[f.fuel.id];
      f.fuel.count--;
      if (f.fuel.count <= 0) f.fuel = null;
    } else {
      f.progress = Math.max(0, f.progress - dt / recipe.smeltTime * 0.5);
      return null;
    }
  }
  if (f.output && (f.output.id !== recipe.output || f.output.count >= STACK_MAX)) return null;

  f.smeltTicks += dt;
  f.progress = Math.min(1, f.smeltTicks / recipe.smeltTime);
  if (f.smeltTicks >= recipe.smeltTime) {
    f.smeltTicks = 0;
    f.progress = 0;
    f.fuelRemaining = Math.max(0, f.fuelRemaining - recipe.fuelCost);
    f.input!.count--;
    if (f.input!.count <= 0) f.input = null;
    if (f.output) f.output.count += 1;
    else f.output = { id: recipe.output, count: 1 };
    return { id: recipe.output, count: 1 };
  }
  return null;
}

// ---------------- interaction ----------------
export interface InteractionEvents {
  onXp: (amount: number) => void;
  onParticles: (x: number, y: number, colorHex: string) => void;
  /** `big` prints the text large (crits, double drops). */
  onFloatingText: (x: number, y: number, text: string, color: string, big?: boolean) => void;
  /** Rising sparks (a double drop). */
  onSparkle?: (x: number, y: number) => void;
  onSound: (name: string) => void;
  onInventoryChanged: () => void;
  onMobKilled: (mob: Mob) => void;
  onFurnaceOpen: (x: number, y: number) => void;
  onPlaced: (blockId: number, tx: number, ty: number) => void;
  onGathered: (blockId: number, count: number) => void;
  onHoeUsed: (tx: number, ty: number) => boolean;
  onSeedPlanted: (tx: number, ty: number, seedId: number) => boolean;
  onCropHarvested: (tx: number, ty: number) => boolean;
  /** Network hook: a block was fully mined (online mode sends it to the server). */
  onBlockBroken?: (tx: number, ty: number, blockId: number) => void;
  /** Network hook: a door was toggled locally. */
  onDoorToggled?: (tx: number, ty: number) => void;
}

export class Interaction {
  miningX = -1;
  miningY = -1;
  miningProgress = 0;
  targetX = -1;
  targetY = -1;
  targetBlock = B.AIR;
  private hitFxTimer = 0;
  private lastMine = 0;
  private lastPlace = 0;
  private lastAttack = 0;

  constructor(
    private world: World,
    private lighting: Lighting,
    private ev: InteractionEvents
  ) {}

  /** Update hover target from mouse world position (for highlight rendering). */
  updateTarget(wx: number, wy: number): void {
    this.targetX = Math.floor(wx);
    this.targetY = Math.floor(wy);
    this.targetBlock = this.world.getSafe(this.targetX, this.targetY);
  }

  private miningDelayMs(p: PlayerState): number {
    const tool = held(p);
    const toolPower = tool ? (ITEM_DEFS[tool.id]?.toolPower ?? 0) : 0;
    return Math.max(100, BASE_MINING_DELAY - (p.skills.miningSpeed || 0) * 50 - toolPower * 2);
  }

  inRange(p: PlayerState, tx: number, ty: number): boolean {
    const dx = tx + 0.5 - (p.x + 0.75);
    const dy = ty + 0.5 - (p.y + 1.5);
    return dx * dx + dy * dy <= MINING_RANGE * MINING_RANGE;
  }

  /**
   * Left mouse button held: attack hovered mob or mine hovered block.
   * Returns true when an action fired (for arm animation etc.).
   */
  leftClick(p: PlayerState, mobs: { mobAt: (x: number, y: number) => Mob | null }, now: number, dt: number): boolean {
    const tx = this.targetX, ty = this.targetY;
    const wx = tx + 0.5, wy = ty + 0.5;

    // everything the cursor does is range-gated like the original (8 tiles)
    if (!this.inRange(p, tx, ty)) { this.miningProgress = 0; this.miningX = -1; return false; }

    // combat first
    const mob = mobs.mobAt(wx, wy);
    if (mob && now - this.lastAttack > ATTACK_COOLDOWN) {
      this.lastAttack = now;
      const item = held(p);
      const crit = Math.random() < CRIT_CHANCE;
      const damage = ((item ? ITEM_DEFS[item.id]?.damage ?? 1 : 1) + p.skills.strength * 2) * (crit ? CRIT_MULT : 1);
      mob.hp -= damage;
      mob.vx = (mob.x > p.x ? 1 : -1) * MOB_KNOCKBACK_X;
      mob.vy = MOB_KNOCKBACK_Y;
      mob.hurtTimer = 150;
      this.ev.onFloatingText(mob.x + mob.w / 2, mob.y, crit ? `CRIT -${damage}` : `-${damage}`, '#ff5252', crit);
      this.ev.onParticles(mob.x + mob.w / 2, mob.y + mob.h / 2, '#ff5252');
      this.ev.onSound(crit ? 'crit' : 'hit');
      if (mob.hp <= 0) this.ev.onMobKilled(mob);
      return true;
    }

    // mining
    const block = this.world.getSafe(tx, ty);
    if (block <= 0 || block === B.BEDROCK || block === B.WATER) { this.miningProgress = 0; this.miningX = -1; return false; }

    if (this.miningX !== tx || this.miningY !== ty) {
      this.miningX = tx; this.miningY = ty; this.miningProgress = 0;
    }
    this.miningProgress += dt;
    // visible feedback while digging: chip particles every ~220 ms
    this.hitFxTimer = (this.hitFxTimer || 0) + dt;
    if (this.hitFxTimer > 220) {
      this.hitFxTimer = 0;
      this.ev.onParticles(tx + 0.5, ty + 0.5, BLOCK_COLOR_HEX(block));
    }
    const delay = this.miningDelayMs(p);
    if (this.miningProgress >= delay) {
      this.miningProgress = 0;
      this.breakBlock(p, tx, ty, block);
      this.lastMine = now;
      return true;
    }
    return false;
  }

  breakBlock(p: PlayerState, tx: number, ty: number, block: number): void {
    this.world.set(tx, ty, B.AIR);
    this.lighting.relight(tx, ty);
    this.ev.onBlockBroken?.(tx, ty, block);

    if (block === B.CHEST || block === B.DUNGEON_CHEST) {
      if (block === B.DUNGEON_CHEST) {
        const loot: { id: number; count: number }[] = [
          { id: B.DIAMOND, count: 2 + Math.floor(Math.random() * 3) },
          { id: B.PLATINUM_INGOT, count: 3 + Math.floor(Math.random() * 5) },
          { id: B.GOLD_INGOT, count: 5 + Math.floor(Math.random() * 10) },
          { id: B.LAPIS_LAZULI, count: 5 + Math.floor(Math.random() * 10) },
        ];
        for (const item of loot) {
          if (Math.random() > 0.3) {
            addItem(p.inventory, item.id, item.count);
            this.ev.onFloatingText(tx + 0.5, ty, `+${item.count} ${itemName(item.id)}`, '#ffd700');
          }
        }
      } else {
        const table = LOOT_TABLES[String(B.CHEST)];
        if (table) {
          for (const entry of table) {
            if (Math.random() < entry.chance) {
              const amount = Math.floor(entry.min + Math.random() * (entry.max - entry.min + 1));
              if (amount > 0) {
                addItem(p.inventory, entry.itemId, amount);
                this.ev.onFloatingText(tx + 0.5, ty, `+${amount} ${itemName(entry.itemId)}`, '#ffd700');
              }
            }
          }
        }
      }
      addItem(p.inventory, B.CHEST, 1);
    } else {
      const doubleDrop = Math.random() < (p.skills.miningLuck || 0) * 0.1;
      const n = 1 + (doubleDrop ? 1 : 0);
      const dropId = block === B.FARMLAND ? B.DIRT : block;
      addItem(p.inventory, dropId, n);
      this.ev.onGathered(block, n);
      if (doubleDrop) {
        this.ev.onFloatingText(tx + 0.5, ty, 'DOUBLE DROP!', '#ffd700', true);
        this.ev.onSparkle?.(tx + 0.5, ty + 0.5);
      }
      // grass occasionally yields seeds (farming starter)
      if (block === B.GRASS) {
        for (const drop of SEED_DROPS) {
          if (Math.random() < drop.chance) {
            addItem(p.inventory, drop.id, 1);
            this.ev.onFloatingText(tx + 0.5, ty - 0.5, itemName(drop.id), '#9ccc65');
          }
        }
      }
    }

    const xp = XP_VALUES[block] || 0;
    if (xp > 0) this.ev.onXp(xp);
    this.ev.onParticles(tx, ty, BLOCK_COLOR_HEX(block));
    this.ev.onSound('mine');
    this.ev.onInventoryChanged();
  }

  /** Right mouse button: interact / place. */
  rightClick(p: PlayerState, now: number): boolean {
    if (now - this.lastPlace < PLACE_COOLDOWN) return false;
    const tx = this.targetX, ty = this.targetY;
    if (!this.inRange(p, tx, ty)) return false;
    const block = this.world.getSafe(tx, ty);
    const item = held(p);
    const def = item ? ITEM_DEFS[item.id] : undefined;

    // furnace open
    if (block === B.FURNACE) {
      this.lastPlace = now;
      this.ev.onFurnaceOpen(tx, ty);
      this.ev.onSound('build');
      return true;
    }

    // door toggle
    if (block === B.DOOR_CLOSED || block === B.DOOR_OPEN) {
      this.lastPlace = now;
      this.world.set(tx, ty, block === B.DOOR_CLOSED ? B.DOOR_OPEN : B.DOOR_CLOSED);
      this.lighting.relight(tx, ty);
      this.ev.onDoorToggled?.(tx, ty);
      this.ev.onSound('build');
      return true;
    }

    // bed: set the respawn point here
    if (block === B.BED) {
      this.lastPlace = now;
      p.spawnX = p.x;
      p.spawnY = p.y;
      this.ev.onFloatingText(p.x + 0.75, p.y - 0.5, 'Spawn point set', '#69f0ae');
      this.ev.onSound('build');
      return true;
    }

    // harvest fully grown crop (aim at the crop tile)
    if (this.ev.onCropHarvested(tx, ty)) {
      this.lastPlace = now;
      this.ev.onSound('build');
      return true;
    }

    // hoe: till grass or dirt into farmland
    if (def?.toolType === 'hoe' && (block === B.GRASS || block === B.DIRT)) {
      this.lastPlace = now;
      if (this.ev.onHoeUsed(tx, ty)) {
        this.ev.onSound('build');
        this.ev.onParticles(tx + 0.5, ty + 0.5, '#5a3d26');
        return true;
      }
    }

    // seeds: plant on farmland (crop occupies the air tile above)
    if (item && SEEDS.has(item.id) && block === B.FARMLAND) {
      this.lastPlace = now;
      if (this.ev.onSeedPlanted(tx, ty - 1, item.id)) {
        item.count--;
        if (item.count <= 0) p.inventory[p.selectedSlot] = null;
        this.ev.onSound('build');
        this.ev.onInventoryChanged();
        return true;
      }
      return false;
    }

    // place block
    if (!item || !def?.placeable) return false;
    if (block !== B.AIR && block !== B.WATER) return false;

    // don't place solid blocks inside the player
    const overlapsPlayer =
      tx >= Math.floor(p.x) && tx <= Math.floor(p.x + 1.5) &&
      ty >= Math.floor(p.y) && ty <= Math.floor(p.y + PLAYER_H);
    const isPassable = [B.TORCH, B.MUSHROOM, B.SAPLING, B.GLOW_TULIP, B.CANDLE, B.CACTUS, B.BAMBOO, B.VINE, B.BED].includes(def.placeable);
    if (overlapsPlayer && !isPassable) return false;

    this.lastPlace = now;
    const placed = def.placeable;
    this.world.set(tx, ty, placed);
    this.lighting.relight(tx, ty);
    item.count--;
    if (item.count <= 0) p.inventory[p.selectedSlot] = null;
    this.ev.onXp(2);
    this.ev.onPlaced(placed, tx, ty);
    this.ev.onSound('build');
    this.ev.onInventoryChanged();
    return true;
  }

  /** Consume held item (F key): potions & food. */
  consume(p: PlayerState): boolean {
    const item = held(p);
    if (!item) return false;
    const def = ITEM_DEFS[item.id];
    if (!def || def.type !== 'consumable') return false;

    if (def.healAmount && def.healAmount > 0) {
      p.health = Math.min(p.maxHealth, p.health + def.healAmount);
      this.ev.onFloatingText(p.x, p.y, `+${def.healAmount} HP`, '#69f0ae');
    }
    if (def.speedBoost) {
      p.speedEffect = def.speedBoost * 1000;
      this.ev.onFloatingText(p.x, p.y, 'Speed!', '#00e676');
    }
    if (def.lightBoost) {
      p.lightEffect = def.lightBoost * 1000;
      this.ev.onFloatingText(p.x, p.y, 'Glow!', '#ffd740');
    }
    item.count--;
    if (item.count <= 0) p.inventory[p.selectedSlot] = null;
    this.ev.onSound('drink');
    this.ev.onInventoryChanged();
    return true;
  }
}

// hex fallback for particles
import { BLOCK_COLORS } from './constants';
const SEEDS = new Set<number>(SEED_DROPS.map(s => s.id));
export function BLOCK_COLOR_HEX(block: number): string {
  return BLOCK_COLORS[block] || '#8d8d8d';
}
