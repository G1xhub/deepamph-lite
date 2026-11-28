// DeepAmph Three.js Edition — game data tables, ported from the original
// Canvas-2D version. Physics values are expressed in TILE units (1 tile = 1 unit).

import { B, ItemDef, MobType } from './types';

// ---------- World ----------
export const WORLD_W = 1600;
export const WORLD_H = 1600;
export const CHUNK = 64;                 // tiles per chunk side (1600 / 64 = 25)
export const CHUNKS_X = WORLD_W / CHUNK;
export const CHUNKS_Y = WORLD_H / CHUNK;

// ---------- Physics (original px/frame values / 16) ----------
export const GRAVITY = 0.4 / 16;
export const TERMINAL_VEL = 10 / 16;
export const PLAYER_SPEED = 3 / 16;
export const JUMP_FORCE = -7.5 / 16;
export const PLAYER_W = 24 / 16;
// slightly under 3 tiles (≈3% smaller) so a 3-tile tunnel fits with slack —
// digging a passage costs 3 blocks instead of 4
export const PLAYER_H = 46.4 / 16;
export const WATER_GRAVITY = 0.1 / 16;
export const WATER_MAX_FALL = 2 / 16;
export const SWIM_UP_V = -2 / 16;
export const TICK_MS = 1000 / 60;

// ---------- Interaction ----------
export const MINING_RANGE = 8;                                   // tiles
export const PLACE_RANGE = 8;
export const ATTACK_RANGE = 8;
export const BASE_MINING_DELAY = 600;                            // ms
export const ATTACK_COOLDOWN = 400;                              // ms
export const PLACE_COOLDOWN = 200;                               // ms
export const MOB_KNOCKBACK_X = 5 / 16;
export const MOB_KNOCKBACK_Y = -3 / 16;
export const PLAYER_INVULN_MS = 800;
export const STACK_MAX = 99;
export const INVENTORY_SIZE = 30;
export const HOTBAR_SIZE = 9;

// ---------- Day / night ----------
export const DAY_LENGTH = 1440;
export const TIME_PER_TICK = 0.0625;      // full day = 384 s (6.4 min) at 60 ticks/s
export const DAY_START = 400;

// ---------- Lighting ----------
export const LIGHT_DECAY_AIR = 0.05;
export const LIGHT_DECAY_WATER = 0.08;
export const LIGHT_DECAY_SOLID = 0.2;
export const MIN_LIGHT = 0.15;           // shader floor so explored areas stay readable at night
export const LIGHT_WINDOW = 26;          // incremental relight radius in tiles

// ---------- Fog of war ----------
export const REVEAL_RADIUS = 12;         // tiles revealed around each player

// ---------- XP ----------
export const XP_VALUES: Record<number, number> = {
  [B.DIRT]: 1, [B.SAND]: 1, [B.STONE]: 2, [B.COAL_ORE]: 10, [B.IRON_ORE]: 20,
  [B.GOLD_ORE]: 50, [B.MITHRIL_ORE]: 100, [B.ADAMANTITE_ORE]: 250, [B.DIAMOND_ORE]: 300,
  [B.PLATINUM_ORE]: 200, [B.OBSIDIAN]: 150, [B.CRYSTAL]: 30, [B.FOSSIL]: 15,
  [B.OAK_LOG]: 5, [B.PINE_LOG]: 5, [B.BEECH_LOG]: 5, [B.JUNGLE_LOG]: 5,
  [B.GLOW_TULIP]: 15, [B.CHEST]: 25, [B.DUNGEON_CHEST]: 25, [B.CANDLE]: 5,
  [B.IRON_INGOT]: 15, [B.GOLD_INGOT]: 25, [B.PLATINUM_INGOT]: 30, [B.DIAMOND]: 50,
  [B.LAPIS_LAZULI]: 20, [B.HELLSTONE]: 12, [B.SOUL_SAND]: 6, [B.SNOW_BLOCK]: 2,
};
export const XP_PLACE = 2;

// ---------- Skills ----------
export const SKILL_INFO: Record<string, { name: string; maxLevel: number; baseCost: number; desc: string; requires?: string }> = {
  miningSpeed: { name: 'Mining Speed', maxLevel: 10, baseCost: 1, desc: '-50 ms mining delay per level' },
  miningLuck: { name: 'Mining Luck', maxLevel: 5, baseCost: 2, desc: '+10% double-drop chance per level', requires: 'miningSpeed' },
  strength: { name: 'Strength', maxLevel: 10, baseCost: 1, desc: '+2 melee damage per level' },
  defense: { name: 'Defense', maxLevel: 10, baseCost: 2, desc: '-2% damage taken per level', requires: 'strength' },
  agility: { name: 'Agility', maxLevel: 5, baseCost: 1, desc: '+10% movement speed per level' },
};

// ---------- Block behavior ----------
// Solidity whitelist ported from the original isSolid().
const NON_SOLID = new Set<number>([
  B.AIR, B.TORCH, B.WATER, B.VINE, B.MUSHROOM, B.GLOW_TULIP, B.CANDLE,
  B.WORKBENCH, B.TABLE, B.CHAIR, B.CHEST, B.STALACTITE, B.STALAGMITE,
  B.DOOR_OPEN, B.SAPLING, B.ALCHEMY_TABLE, B.ANVIL, B.FURNACE, B.BED,
  B.OAK_LOG, B.PINE_LOG, B.BEECH_LOG, B.JUNGLE_LOG,
  B.CORAL, B.DUNGEON_CHEST, B.DUNGEON_SPAWNER, B.CACTUS, B.BAMBOO,
]);
export const isSolid = (b: number): boolean => !NON_SOLID.has(b);

// Blocks a player can walk through but which still block sky light fully
// (treated like any solid for the sky heightmap).
// Light emission (0..15), ported from ITEM_DEFINITIONS of the original.
export const EMISSIONS: Record<number, number> = {
  [B.TORCH]: 15, [B.CANDLE]: 13, [B.GLOW_TULIP]: 12, [B.CRYSTAL]: 10,
  [B.MITHRIL_ORE]: 5, [B.ADAMANTITE_ORE]: 3, [B.LAVA]: 13,
};

// "Full" tiles visually cover the wall layer behind them.
export const coversWall = (b: number): boolean => isSolid(b) && b !== B.GLASS && b !== B.ICE;

// ---------- Colors (used for minimap + atlas generation) ----------
export const BLOCK_COLORS: Record<number, string> = {
  [B.DIRT]: '#5d4037', [B.GRASS]: '#2e7d32', [B.STONE]: '#455a64',
  [B.OAK_LOG]: '#4e342e', [B.PINE_LOG]: '#3e2723', [B.BEECH_LOG]: '#6d4c41', [B.JUNGLE_LOG]: '#5d4037',
  [B.OAK_LEAVES]: '#1b5e20', [B.PINE_LEAVES]: '#004d40', [B.BEECH_LEAVES]: '#388e3c', [B.JUNGLE_LEAVES]: '#2e7d32',
  [B.SAPLING]: '#66bb6a',
  [B.SAND]: '#fbc02d', [B.COAL_ORE]: '#212121', [B.IRON_ORE]: '#b0bec5', [B.GOLD_ORE]: '#ffab00',
  [B.MITHRIL_ORE]: '#00bfa5', [B.ADAMANTITE_ORE]: '#7b1fa2', [B.BEDROCK]: '#050505',
  [B.PLANKS]: '#a1887f', [B.BRICK]: '#5d4037', [B.TORCH]: '#ff6d00',
  [B.DIAMOND_ORE]: '#00e5ff', [B.PLATINUM_ORE]: '#e5e5e5', [B.OBSIDIAN]: '#1a1a2e',
  [B.GLASS]: '#b3e5fc', [B.ICE]: '#e0f7fa', [B.SNOW_BLOCK]: '#ffffff',
  [B.WATER]: '#29b6f6', [B.VINE]: '#33691e', [B.MUSHROOM]: '#c62828', [B.GLOW_TULIP]: '#00e5ff',
  [B.STALACTITE]: '#616161', [B.STALAGMITE]: '#616161', [B.CRYSTAL]: '#e040fb', [B.FOSSIL]: '#d7ccc8',
  [B.WORKBENCH]: '#5d4037', [B.TABLE]: '#6d4c41', [B.CHAIR]: '#8d6e63', [B.CHEST]: '#795548',
  [B.CANDLE]: '#ffc107', [B.DOOR_CLOSED]: '#3e2723', [B.DOOR_OPEN]: '#3e2723',
  [B.BED]: '#8d2f2f',
  [B.ANVIL]: '#424242', [B.FURNACE]: '#616161', [B.ALCHEMY_TABLE]: '#512da8',
  [B.CACTUS]: '#2e7d32', [B.CORAL]: '#ff6d88', [B.HELLSTONE]: '#8a2c2c', [B.SOUL_SAND]: '#584838',
  [B.LAVA]: '#ff5722', [B.BAMBOO]: '#9ccc65',
  [B.DUNGEON_BRICK]: '#37474f', [B.DUNGEON_CHEST]: '#5c3a21', [B.DUNGEON_SPAWNER]: '#251f38',
  [B.FARMLAND]: '#5a3d26',
  [B.WHEAT]: '#e6c229', [B.CARROT]: '#ff8c42', [B.POTATO]: '#d9b380',
  [B.WHEAT_SEEDS]: '#9ccc65', [B.CARROT_SEEDS]: '#8bc34a', [B.POTATO_SEEDS]: '#aed581',
  [B.FISH]: '#7ec8ff', [B.SALMON]: '#ff9e9e', [B.TUNA]: '#5c7fa3', [B.CLOWNFISH]: '#ff6d3a',
  [B.HOE]: '#8d6e63', [B.FISHING_ROD]: '#a1887f',
  // item-only ids (icons / drops)
  [B.IRON_INGOT]: '#b0bec5', [B.GOLD_INGOT]: '#ffab00', [B.PLATINUM_INGOT]: '#e5e5e5',
  [B.DIAMOND]: '#00e5ff', [B.BONE]: '#efebe9', [B.CHARCOAL]: '#212121', [B.LEATHER]: '#8d6e63',
  [B.SLIME]: '#7cb342', [B.CHITIN]: '#a1887f', [B.MAGMA_SHELL]: '#bf360c', [B.LAPIS_LAZULI]: '#3949ab',
  [B.GUNPOWDER]: '#616161', [B.POTION_HEALTH]: '#f44336', [B.POTION_SPEED]: '#00e676', [B.POTION_LIGHT]: '#ffd740',
  [B.WOOD_PICKAXE]: '#8d6e63', [B.WOOD_AXE]: '#8d6e63', [B.WOOD_SWORD]: '#8d6e63',
  [B.STONE_PICKAXE]: '#757575', [B.STONE_AXE]: '#757575', [B.STONE_SWORD]: '#757575',
  [B.IRON_PICKAXE]: '#cfd8dc', [B.IRON_AXE]: '#cfd8dc', [B.IRON_SWORD]: '#cfd8dc',
  [B.DIAMOND_PICKAXE]: '#00e5ff', [B.DIAMOND_AXE]: '#00e5ff', [B.PLATINUM_SWORD]: '#e5e5e5',
  [B.WOOD_HELMET]: '#a1887f', [B.WOOD_CHEST]: '#a1887f', [B.WOOD_LEGS]: '#a1887f',
  [B.LEATHER_HELMET]: '#8d6e63', [B.LEATHER_CHEST]: '#8d6e63', [B.LEATHER_LEGS]: '#8d6e63',
  [B.IRON_HELMET]: '#cfd8dc', [B.IRON_CHEST]: '#cfd8dc', [B.IRON_LEGS]: '#cfd8dc',
  [B.PLATINUM_HELMET]: '#e5e5e5', [B.PLATINUM_CHEST]: '#e5e5e5', [B.PLATINUM_LEGS]: '#e5e5e5',
  [B.DIAMOND_HELMET]: '#00e5ff', [B.DIAMOND_CHEST]: '#00e5ff', [B.DIAMOND_LEGS]: '#00e5ff',
};

// ---------- Item definitions ----------
export const ITEM_DEFS: Record<number, ItemDef> = {
  [B.DIRT]: { name: 'Dirt', type: 'block', placeable: B.DIRT },
  [B.GRASS]: { name: 'Grass', type: 'block', placeable: B.GRASS },
  [B.STONE]: { name: 'Stone', type: 'block', placeable: B.STONE },
  [B.OAK_LOG]: { name: 'Oak Log', type: 'material', placeable: B.OAK_LOG },
  [B.PINE_LOG]: { name: 'Pine Log', type: 'material', placeable: B.PINE_LOG },
  [B.BEECH_LOG]: { name: 'Beech Log', type: 'material', placeable: B.BEECH_LOG },
  [B.JUNGLE_LOG]: { name: 'Jungle Log', type: 'material', placeable: B.JUNGLE_LOG },
  [B.OAK_LEAVES]: { name: 'Oak Leaves', type: 'block', placeable: B.OAK_LEAVES },
  [B.PINE_LEAVES]: { name: 'Pine Leaves', type: 'block', placeable: B.PINE_LEAVES },
  [B.BEECH_LEAVES]: { name: 'Beech Leaves', type: 'block', placeable: B.BEECH_LEAVES },
  [B.JUNGLE_LEAVES]: { name: 'Jungle Leaves', type: 'block', placeable: B.JUNGLE_LEAVES },
  [B.SAPLING]: { name: 'Sapling', type: 'block', placeable: B.SAPLING },
  [B.SAND]: { name: 'Sand', type: 'block', placeable: B.SAND },
  [B.COAL_ORE]: { name: 'Coal Ore', type: 'block', placeable: B.COAL_ORE },
  [B.IRON_ORE]: { name: 'Iron Ore', type: 'material', placeable: B.IRON_ORE },
  [B.GOLD_ORE]: { name: 'Gold Ore', type: 'material', placeable: B.GOLD_ORE },
  [B.MITHRIL_ORE]: { name: 'Mithril Ore', type: 'material', placeable: B.MITHRIL_ORE },
  [B.ADAMANTITE_ORE]: { name: 'Adamantite Ore', type: 'material', placeable: B.ADAMANTITE_ORE },
  [B.CRYSTAL]: { name: 'Crystal', type: 'material', placeable: B.CRYSTAL },
  [B.FOSSIL]: { name: 'Fossil', type: 'material' },
  [B.PLANKS]: { name: 'Wood Planks', type: 'block', placeable: B.PLANKS },
  [B.BRICK]: { name: 'Stone Bricks', type: 'block', placeable: B.BRICK },
  [B.TORCH]: { name: 'Torch', type: 'block', placeable: B.TORCH, emission: 15 },
  [B.VINE]: { name: 'Vine', type: 'material' },
  [B.MUSHROOM]: { name: 'Mushroom', type: 'material', placeable: B.MUSHROOM },
  [B.GLOW_TULIP]: { name: 'Glow Tulip', type: 'block', placeable: B.GLOW_TULIP, emission: 12 },
  [B.STALACTITE]: { name: 'Stalactite', type: 'material' },
  [B.STALAGMITE]: { name: 'Stalagmite', type: 'material' },
  [B.WORKBENCH]: { name: 'Workbench', type: 'furniture', placeable: B.WORKBENCH },
  [B.TABLE]: { name: 'Table', type: 'furniture', placeable: B.TABLE },
  [B.CHAIR]: { name: 'Chair', type: 'furniture', placeable: B.CHAIR },
  [B.CHEST]: { name: 'Chest', type: 'furniture', placeable: B.CHEST },
  [B.CANDLE]: { name: 'Candelabra', type: 'furniture', placeable: B.CANDLE, emission: 13 },
  [B.DOOR_CLOSED]: { name: 'Door', type: 'furniture', placeable: B.DOOR_CLOSED },
  [B.BED]: { name: 'Bed', type: 'furniture', placeable: B.BED },
  [B.ANVIL]: { name: 'Anvil', type: 'furniture', placeable: B.ANVIL },
  [B.FURNACE]: { name: 'Furnace', type: 'furniture', placeable: B.FURNACE },
  [B.ALCHEMY_TABLE]: { name: 'Alchemy Table', type: 'furniture', placeable: B.ALCHEMY_TABLE },
  [B.OBSIDIAN]: { name: 'Obsidian', type: 'block', placeable: B.OBSIDIAN },
  [B.GLASS]: { name: 'Glass', type: 'block', placeable: B.GLASS },
  [B.ICE]: { name: 'Ice', type: 'block', placeable: B.ICE },
  [B.SNOW_BLOCK]: { name: 'Snow Block', type: 'block', placeable: B.SNOW_BLOCK },
  [B.CACTUS]: { name: 'Cactus', type: 'block', placeable: B.CACTUS },
  [B.CORAL]: { name: 'Coral', type: 'block', placeable: B.CORAL },
  [B.HELLSTONE]: { name: 'Hellstone', type: 'block', placeable: B.HELLSTONE },
  [B.SOUL_SAND]: { name: 'Soul Sand', type: 'block', placeable: B.SOUL_SAND },
  [B.LAVA]: { name: 'Lava', type: 'block' },
  [B.BAMBOO]: { name: 'Bamboo', type: 'material', placeable: B.BAMBOO },
  [B.DUNGEON_BRICK]: { name: 'Dungeon Brick', type: 'block', placeable: B.DUNGEON_BRICK },
  [B.DUNGEON_CHEST]: { name: 'Dungeon Chest', type: 'furniture', placeable: B.DUNGEON_CHEST },
  [B.DUNGEON_SPAWNER]: { name: 'Dungeon Spawner', type: 'furniture', placeable: B.DUNGEON_SPAWNER },
  [B.IRON_INGOT]: { name: 'Iron Ingot', type: 'material' },
  [B.GOLD_INGOT]: { name: 'Gold Ingot', type: 'material' },
  [B.PLATINUM_INGOT]: { name: 'Platinum Ingot', type: 'material' },
  [B.DIAMOND]: { name: 'Diamond', type: 'material' },
  [B.BONE]: { name: 'Bone', type: 'material' },
  [B.CHARCOAL]: { name: 'Charcoal', type: 'material' },
  [B.LEATHER]: { name: 'Leather', type: 'material' },
  [B.SLIME]: { name: 'Slime', type: 'material' },
  [B.CHITIN]: { name: 'Chitin', type: 'material' },
  [B.MAGMA_SHELL]: { name: 'Magma Shell', type: 'material' },
  [B.LAPIS_LAZULI]: { name: 'Lapis Lazuli', type: 'material' },
  [B.GUNPOWDER]: { name: 'Gunpowder', type: 'material' },
  [B.POTION_HEALTH]: { name: 'Health Potion', type: 'consumable', healAmount: 50 },  [B.HOE]: { name: 'Hoe', type: 'tool', toolType: 'none', toolPower: 15, damage: 2 },
  [B.FISHING_ROD]: { name: 'Fishing Rod', type: 'tool', toolType: 'none', damage: 1 },
  [B.WHEAT_SEEDS]: { name: 'Wheat Seeds', type: 'material' },
  [B.CARROT_SEEDS]: { name: 'Carrot Seeds', type: 'material' },
  [B.POTATO_SEEDS]: { name: 'Potato Seeds', type: 'material' },
  [B.WHEAT]: { name: 'Wheat', type: 'consumable', healAmount: 5 },
  [B.CARROT]: { name: 'Carrot', type: 'consumable', healAmount: 8 },
  [B.POTATO]: { name: 'Potato', type: 'consumable', healAmount: 6 },
  [B.FARMLAND]: { name: 'Farmland', type: 'block' },
  [B.FISH]: { name: 'Fish', type: 'consumable', healAmount: 10 },
  [B.SALMON]: { name: 'Salmon', type: 'consumable', healAmount: 15 },
  [B.TUNA]: { name: 'Tuna', type: 'consumable', healAmount: 20 },
  [B.CLOWNFISH]: { name: 'Clownfish', type: 'consumable', healAmount: 12 },

  [B.POTION_SPEED]: { name: 'Potion of Speed', type: 'consumable', speedBoost: 30 },
  [B.POTION_LIGHT]: { name: 'Potion of Light', type: 'consumable', lightBoost: 120 },
  // Tools
  [B.WOOD_PICKAXE]: { name: 'Wood Pickaxe', type: 'tool', toolType: 'pickaxe', toolPower: 10, damage: 3 },
  [B.WOOD_AXE]: { name: 'Wood Axe', type: 'tool', toolType: 'axe', toolPower: 10, damage: 4 },
  [B.WOOD_SWORD]: { name: 'Wood Sword', type: 'weapon', toolType: 'sword', damage: 7 },
  [B.STONE_PICKAXE]: { name: 'Stone Pickaxe', type: 'tool', toolType: 'pickaxe', toolPower: 25, damage: 5 },
  [B.STONE_AXE]: { name: 'Stone Axe', type: 'tool', toolType: 'axe', toolPower: 25, damage: 6 },
  [B.STONE_SWORD]: { name: 'Stone Sword', type: 'weapon', toolType: 'sword', damage: 10 },
  [B.IRON_PICKAXE]: { name: 'Iron Pickaxe', type: 'tool', toolType: 'pickaxe', toolPower: 45, damage: 7 },
  [B.IRON_AXE]: { name: 'Iron Axe', type: 'tool', toolType: 'axe', toolPower: 45, damage: 8 },
  [B.IRON_SWORD]: { name: 'Iron Sword', type: 'weapon', toolType: 'sword', damage: 15 },
  [B.PLATINUM_SWORD]: { name: 'Platinum Sword', type: 'weapon', toolType: 'sword', damage: 18 },
  [B.DIAMOND_PICKAXE]: { name: 'Diamond Pickaxe', type: 'tool', toolType: 'pickaxe', toolPower: 80, damage: 12 },
  [B.DIAMOND_AXE]: { name: 'Diamond Axe', type: 'tool', toolType: 'axe', toolPower: 80, damage: 13 },
  // Armor
  [B.LEATHER_HELMET]: { name: 'Leather Helmet', type: 'armor', armorSlot: 'head', defense: 1 },
  [B.LEATHER_CHEST]: { name: 'Leather Chestplate', type: 'armor', armorSlot: 'body', defense: 2 },
  [B.LEATHER_LEGS]: { name: 'Leather Greaves', type: 'armor', armorSlot: 'legs', defense: 1 },
  [B.WOOD_HELMET]: { name: 'Wood Helmet', type: 'armor', armorSlot: 'head', defense: 2 },
  [B.WOOD_CHEST]: { name: 'Wood Breastplate', type: 'armor', armorSlot: 'body', defense: 3 },
  [B.WOOD_LEGS]: { name: 'Wood Greaves', type: 'armor', armorSlot: 'legs', defense: 2 },
  [B.IRON_HELMET]: { name: 'Iron Helmet', type: 'armor', armorSlot: 'head', defense: 4 },
  [B.IRON_CHEST]: { name: 'Iron Chainmail', type: 'armor', armorSlot: 'body', defense: 5 },
  [B.IRON_LEGS]: { name: 'Iron Greaves', type: 'armor', armorSlot: 'legs', defense: 4 },
  [B.PLATINUM_HELMET]: { name: 'Platinum Helmet', type: 'armor', armorSlot: 'head', defense: 6 },
  [B.PLATINUM_CHEST]: { name: 'Platinum Chestplate', type: 'armor', armorSlot: 'body', defense: 8 },
  [B.PLATINUM_LEGS]: { name: 'Platinum Greaves', type: 'armor', armorSlot: 'legs', defense: 6 },
  [B.DIAMOND_HELMET]: { name: 'Diamond Helmet', type: 'armor', armorSlot: 'head', defense: 8 },
  [B.DIAMOND_CHEST]: { name: 'Diamond Chestplate', type: 'armor', armorSlot: 'body', defense: 10 },
  [B.DIAMOND_LEGS]: { name: 'Diamond Greaves', type: 'armor', armorSlot: 'legs', defense: 8 },
};

export const itemName = (id: number): string => ITEM_DEFS[id]?.name ?? 'Unknown';

// ---------- Crafting ----------
export interface Recipe {
  result: { id: number; count: number };
  ingredients: { id: number; count: number }[];
  category: 'Building' | 'Furniture' | 'Tools' | 'Armor' | 'Alchemy';
  requiresStation?: number;   // nearby block id needed
}

export const RECIPES: Recipe[] = [
  { result: { id: B.PLANKS, count: 4 }, ingredients: [{ id: B.OAK_LOG, count: 1 }], category: 'Building' },
  { result: { id: B.PLANKS, count: 4 }, ingredients: [{ id: B.PINE_LOG, count: 1 }], category: 'Building' },
  { result: { id: B.PLANKS, count: 4 }, ingredients: [{ id: B.BEECH_LOG, count: 1 }], category: 'Building' },
  { result: { id: B.BRICK, count: 4 }, ingredients: [{ id: B.STONE, count: 1 }], category: 'Building' },
  { result: { id: B.TORCH, count: 4 }, ingredients: [{ id: B.PLANKS, count: 1 }, { id: B.COAL_ORE, count: 1 }], category: 'Building' },
  { result: { id: B.WORKBENCH, count: 1 }, ingredients: [{ id: B.PLANKS, count: 10 }], category: 'Furniture' },
  { result: { id: B.TABLE, count: 1 }, ingredients: [{ id: B.PLANKS, count: 8 }, { id: B.OAK_LOG, count: 2 }], category: 'Furniture' },
  { result: { id: B.CHAIR, count: 1 }, ingredients: [{ id: B.PLANKS, count: 4 }], category: 'Furniture' },
  { result: { id: B.CHEST, count: 1 }, ingredients: [{ id: B.PLANKS, count: 8 }, { id: B.IRON_ORE, count: 1 }], category: 'Furniture' },
  { result: { id: B.CANDLE, count: 1 }, ingredients: [{ id: B.GOLD_ORE, count: 1 }, { id: B.TORCH, count: 1 }], category: 'Furniture' },
  { result: { id: B.DOOR_CLOSED, count: 1 }, ingredients: [{ id: B.PLANKS, count: 6 }], category: 'Furniture' },
  { result: { id: B.BED, count: 1 }, ingredients: [{ id: B.PLANKS, count: 10 }, { id: B.LEATHER, count: 5 }], category: 'Furniture' },
  { result: { id: B.ANVIL, count: 1 }, ingredients: [{ id: B.IRON_INGOT, count: 5 }], category: 'Furniture' },
  { result: { id: B.FURNACE, count: 1 }, ingredients: [{ id: B.STONE, count: 8 }, { id: B.IRON_ORE, count: 1 }], category: 'Furniture' },
  { result: { id: B.ALCHEMY_TABLE, count: 1 }, ingredients: [{ id: B.PLANKS, count: 10 }, { id: B.GLOW_TULIP, count: 2 }], category: 'Furniture' },
  { result: { id: B.WOOD_PICKAXE, count: 1 }, ingredients: [{ id: B.PLANKS, count: 10 }], category: 'Tools' },
  { result: { id: B.WOOD_AXE, count: 1 }, ingredients: [{ id: B.PLANKS, count: 8 }], category: 'Tools' },
  { result: { id: B.WOOD_SWORD, count: 1 }, ingredients: [{ id: B.PLANKS, count: 15 }], category: 'Tools' },
  { result: { id: B.STONE_PICKAXE, count: 1 }, ingredients: [{ id: B.STONE, count: 15 }, { id: B.PLANKS, count: 5 }], category: 'Tools', requiresStation: B.WORKBENCH },
  { result: { id: B.STONE_AXE, count: 1 }, ingredients: [{ id: B.STONE, count: 12 }, { id: B.PLANKS, count: 4 }], category: 'Tools', requiresStation: B.WORKBENCH },
  { result: { id: B.STONE_SWORD, count: 1 }, ingredients: [{ id: B.STONE, count: 20 }, { id: B.PLANKS, count: 5 }], category: 'Tools', requiresStation: B.WORKBENCH },
  { result: { id: B.IRON_PICKAXE, count: 1 }, ingredients: [{ id: B.IRON_INGOT, count: 6 }, { id: B.PLANKS, count: 3 }], category: 'Tools', requiresStation: B.ANVIL },
  { result: { id: B.IRON_AXE, count: 1 }, ingredients: [{ id: B.IRON_INGOT, count: 3 }, { id: B.PLANKS, count: 2 }], category: 'Tools', requiresStation: B.ANVIL },
  { result: { id: B.IRON_SWORD, count: 1 }, ingredients: [{ id: B.IRON_INGOT, count: 5 }, { id: B.PLANKS, count: 2 }], category: 'Tools', requiresStation: B.ANVIL },
  { result: { id: B.PLATINUM_SWORD, count: 1 }, ingredients: [{ id: B.PLATINUM_INGOT, count: 5 }, { id: B.PLANKS, count: 2 }], category: 'Tools', requiresStation: B.ANVIL },
  { result: { id: B.DIAMOND_PICKAXE, count: 1 }, ingredients: [{ id: B.DIAMOND, count: 3 }, { id: B.PLANKS, count: 2 }], category: 'Tools', requiresStation: B.ANVIL },
  { result: { id: B.DIAMOND_AXE, count: 1 }, ingredients: [{ id: B.DIAMOND, count: 3 }, { id: B.PLANKS, count: 2 }], category: 'Tools', requiresStation: B.ANVIL },
  { result: { id: B.LEATHER_HELMET, count: 1 }, ingredients: [{ id: B.LEATHER, count: 6 }], category: 'Armor' },
  { result: { id: B.LEATHER_CHEST, count: 1 }, ingredients: [{ id: B.LEATHER, count: 10 }], category: 'Armor' },
  { result: { id: B.LEATHER_LEGS, count: 1 }, ingredients: [{ id: B.LEATHER, count: 8 }], category: 'Armor' },
  { result: { id: B.WOOD_HELMET, count: 1 }, ingredients: [{ id: B.OAK_LOG, count: 20 }], category: 'Armor' },
  { result: { id: B.WOOD_CHEST, count: 1 }, ingredients: [{ id: B.OAK_LOG, count: 30 }], category: 'Armor' },
  { result: { id: B.WOOD_LEGS, count: 1 }, ingredients: [{ id: B.OAK_LOG, count: 25 }], category: 'Armor' },
  { result: { id: B.IRON_HELMET, count: 1 }, ingredients: [{ id: B.IRON_INGOT, count: 5 }], category: 'Armor', requiresStation: B.ANVIL },
  { result: { id: B.IRON_CHEST, count: 1 }, ingredients: [{ id: B.IRON_INGOT, count: 8 }], category: 'Armor', requiresStation: B.ANVIL },
  { result: { id: B.IRON_LEGS, count: 1 }, ingredients: [{ id: B.IRON_INGOT, count: 7 }], category: 'Armor', requiresStation: B.ANVIL },
  { result: { id: B.PLATINUM_HELMET, count: 1 }, ingredients: [{ id: B.PLATINUM_INGOT, count: 5 }], category: 'Armor', requiresStation: B.ANVIL },
  { result: { id: B.PLATINUM_CHEST, count: 1 }, ingredients: [{ id: B.PLATINUM_INGOT, count: 8 }], category: 'Armor', requiresStation: B.ANVIL },
  { result: { id: B.PLATINUM_LEGS, count: 1 }, ingredients: [{ id: B.PLATINUM_INGOT, count: 7 }], category: 'Armor', requiresStation: B.ANVIL },
  { result: { id: B.DIAMOND_HELMET, count: 1 }, ingredients: [{ id: B.DIAMOND, count: 5 }], category: 'Armor', requiresStation: B.ANVIL },
  { result: { id: B.DIAMOND_CHEST, count: 1 }, ingredients: [{ id: B.DIAMOND, count: 8 }], category: 'Armor', requiresStation: B.ANVIL },
  { result: { id: B.DIAMOND_LEGS, count: 1 }, ingredients: [{ id: B.DIAMOND, count: 7 }], category: 'Armor', requiresStation: B.ANVIL },
  { result: { id: B.HOE, count: 1 }, ingredients: [{ id: B.PLANKS, count: 4 }, { id: B.STONE, count: 2 }], category: 'Tools' },
  { result: { id: B.FISHING_ROD, count: 1 }, ingredients: [{ id: B.PLANKS, count: 10 }, { id: B.VINE, count: 3 }], category: 'Tools' },
  { result: { id: B.POTION_HEALTH, count: 1 }, ingredients: [{ id: B.MUSHROOM, count: 2 }, { id: B.GLOW_TULIP, count: 1 }], category: 'Alchemy', requiresStation: B.ALCHEMY_TABLE },
  { result: { id: B.POTION_SPEED, count: 1 }, ingredients: [{ id: B.SLIME, count: 2 }, { id: B.MUSHROOM, count: 1 }], category: 'Alchemy', requiresStation: B.ALCHEMY_TABLE },
  { result: { id: B.POTION_LIGHT, count: 1 }, ingredients: [{ id: B.GLOW_TULIP, count: 2 }, { id: B.CRYSTAL, count: 1 }], category: 'Alchemy', requiresStation: B.ALCHEMY_TABLE },
];

// ---------- Smelting ----------
export const SMELTING: { input: number; output: number; fuelCost: number; smeltTime: number }[] = [
  { input: B.IRON_ORE, output: B.IRON_INGOT, fuelCost: 1, smeltTime: 200 },
  { input: B.GOLD_ORE, output: B.GOLD_INGOT, fuelCost: 1, smeltTime: 200 },
  { input: B.PLATINUM_ORE, output: B.PLATINUM_INGOT, fuelCost: 2, smeltTime: 300 },
  { input: B.DIAMOND_ORE, output: B.DIAMOND, fuelCost: 2, smeltTime: 400 },
  { input: B.SAND, output: B.GLASS, fuelCost: 1, smeltTime: 150 },
  { input: B.OAK_LOG, output: B.CHARCOAL, fuelCost: 0, smeltTime: 100 },
  { input: B.PINE_LOG, output: B.CHARCOAL, fuelCost: 0, smeltTime: 100 },
  { input: B.BEECH_LOG, output: B.CHARCOAL, fuelCost: 0, smeltTime: 100 },
];
export const FUEL_VALUES: Record<number, number> = { [B.COAL_ORE]: 8, [B.CHARCOAL]: 8 };

// ---------- Mobs ----------
// `vis` optionally overrides the drawn sprite size (flying mobs render larger
// than their hitbox so they stay visible); mobs without `vis` are drawn at
// hitbox size. XP is granted per type on kill.
export const MOB_STATS: Record<MobType, { hp: number; damage: number; speed: number; w: number; h: number; xp: number; vis?: { w: number; h: number } }> = {
  firefly: { hp: 1, damage: 0, speed: 0.5 / 16, w: 0.5, h: 0.5, xp: 2, vis: { w: 1.0, h: 1.0 } },
  rabbit: { hp: 10, damage: 0, speed: 0.8 / 16, w: 1.0, h: 0.9, xp: 8 },
  bat: { hp: 20, damage: 3, speed: 1.5 / 16, w: 0.9, h: 0.8, xp: 12, vis: { w: 1.2, h: 1.0 } },
  snail: { hp: 30, damage: 2, speed: 0.2 / 16, w: 0.9, h: 0.6, xp: 10 },
  crab: { hp: 60, damage: 8, speed: 0.8 / 16, w: 1.2, h: 0.8, xp: 25 },
  beetle: { hp: 120, damage: 15, speed: 1.2 / 16, w: 1.2, h: 0.9, xp: 50 },
  wolf: { hp: 80, damage: 12, speed: 1.5 / 16, w: 1.4, h: 1.0, xp: 35 },
  spider: { hp: 40, damage: 6, speed: 2.0 / 16, w: 1.2, h: 0.8, xp: 18 },
  skeleton: { hp: 100, damage: 10, speed: 1.0 / 16, w: 1.0, h: 2.0, xp: 35 },
  zombie: { hp: 150, damage: 8, speed: 0.6 / 16, w: 1.2, h: 2.0, xp: 40 },
  slime: { hp: 20, damage: 5, speed: 1.2 / 16, w: 1.0, h: 0.8, xp: 12 },
  wisp: { hp: 35, damage: 4, speed: 1.4 / 16, w: 0.9, h: 0.9, xp: 20, vis: { w: 1.1, h: 1.1 } },
  gargoyle: { hp: 90, damage: 14, speed: 1.3 / 16, w: 1.3, h: 1.3, xp: 55, vis: { w: 1.5, h: 1.5 } },
  frostwolf: { hp: 130, damage: 16, speed: 1.7 / 16, w: 1.4, h: 1.0, xp: 65 },
};

/** Mobs whose AI flies (no gravity, free steering). */
export const FLYING_MOBS: ReadonlySet<string> = new Set(['bat', 'firefly', 'wisp', 'gargoyle']);

export const LOOT_TABLES: Record<string, { itemId: number; chance: number; min: number; max: number }[]> = {
  rabbit: [{ itemId: B.LEATHER, chance: 0.1, min: 1, max: 1 }],
  bat: [{ itemId: B.LEATHER, chance: 0.5, min: 1, max: 2 }],
  firefly: [{ itemId: B.GLOW_TULIP, chance: 0.05, min: 1, max: 1 }],
  snail: [{ itemId: B.SLIME, chance: 0.8, min: 1, max: 3 }, { itemId: B.MUSHROOM, chance: 0.3, min: 1, max: 2 }],
  crab: [{ itemId: B.CHITIN, chance: 0.7, min: 1, max: 2 }, { itemId: B.SAND, chance: 0.5, min: 2, max: 5 }],
  beetle: [{ itemId: B.MAGMA_SHELL, chance: 0.8, min: 1, max: 2 }, { itemId: B.COAL_ORE, chance: 0.5, min: 2, max: 4 }, { itemId: B.ADAMANTITE_ORE, chance: 0.1, min: 1, max: 1 }],
  wolf: [{ itemId: B.LEATHER, chance: 0.7, min: 1, max: 3 }, { itemId: B.BONE, chance: 0.5, min: 1, max: 2 }],
  spider: [{ itemId: B.SLIME, chance: 0.9, min: 1, max: 3 }, { itemId: B.BONE, chance: 0.3, min: 1, max: 1 }],
  skeleton: [{ itemId: B.BONE, chance: 1.0, min: 2, max: 5 }, { itemId: B.IRON_ORE, chance: 0.2, min: 1, max: 2 }],
  zombie: [{ itemId: B.LEATHER, chance: 0.6, min: 1, max: 2 }, { itemId: B.IRON_ORE, chance: 0.3, min: 1, max: 2 }],
  slime: [{ itemId: B.SLIME, chance: 1.0, min: 1, max: 3 }],
  wisp: [{ itemId: B.GLOW_TULIP, chance: 0.15, min: 1, max: 1 }, { itemId: B.TORCH, chance: 0.3, min: 1, max: 3 }],
  gargoyle: [{ itemId: B.MAGMA_SHELL, chance: 0.6, min: 1, max: 2 }, { itemId: B.ADAMANTITE_ORE, chance: 0.15, min: 1, max: 2 }],
  frostwolf: [{ itemId: B.LEATHER, chance: 0.7, min: 1, max: 3 }, { itemId: B.SNOW_BLOCK, chance: 0.5, min: 2, max: 4 }],
  // Chest block
  [B.CHEST]: [
    { itemId: B.GOLD_ORE, chance: 0.8, min: 2, max: 8 },
    { itemId: B.IRON_ORE, chance: 0.8, min: 2, max: 8 },
    { itemId: B.POTION_HEALTH, chance: 0.5, min: 1, max: 3 },
    { itemId: B.POTION_SPEED, chance: 0.3, min: 1, max: 2 },
    { itemId: B.TORCH, chance: 0.9, min: 5, max: 15 },
    { itemId: B.IRON_SWORD, chance: 0.1, min: 1, max: 1 },
  ],
};

// ---------- Misc ----------
export const SAVE_KEY = 'deepamph_three_save_v1';
export const MOB_CAP = 50;
export const DESPAWN_DIST = 140;   // tiles

// ================= Content: bosses, npcs, quests, farming, fishing, spells =================
import type { QuestDef, AchievementDef } from './types';

// `size` is the hitbox in tiles (default 3); `xp` is granted on kill.
export const BOSS_STATS: Record<string, { hp: number; touchDmg: number; name: string; size?: number; xp: number; loot: { id: number; count: number }[] }> = {
  cave_guardian: {
    hp: 500, touchDmg: 20, name: 'Cave Guardian', xp: 500,
    loot: [{ id: B.DIAMOND, count: 5 }, { id: B.PLATINUM_INGOT, count: 3 }],
  },
  forest_king: {
    hp: 400, touchDmg: 15, name: 'Forest King', xp: 500,
    loot: [{ id: B.DIAMOND, count: 3 }, { id: B.PLATINUM_INGOT, count: 5 }],
  },
  nether_titan: {
    hp: 700, touchDmg: 25, name: 'Nether Titan', size: 4, xp: 650,
    loot: [{ id: B.DIAMOND, count: 8 }, { id: B.PLATINUM_INGOT, count: 4 }],
  },
};

export interface NpcDef {
  name: string;
  trades: { give: { id: number; count: number }; receive: { id: number; count: number } }[];
  greeting: string;
}

export const NPC_DEFS: Record<string, NpcDef> = {
  merchant: {
    name: 'Marco', greeting: 'Fine goods for a fine miner!',
    trades: [
      { give: { id: B.IRON_ORE, count: 5 }, receive: { id: B.GOLD_ORE, count: 2 } },
      { give: { id: B.COAL_ORE, count: 10 }, receive: { id: B.IRON_ORE, count: 3 } },
      { give: { id: B.LEATHER, count: 5 }, receive: { id: B.IRON_ORE, count: 2 } },
      { give: { id: B.GOLD_INGOT, count: 1 }, receive: { id: B.DIAMOND, count: 1 } },
    ],
  },
  blacksmith: {
    name: 'Bruno', greeting: 'Bring ingots, get steel!',
    trades: [
      { give: { id: B.IRON_INGOT, count: 5 }, receive: { id: B.IRON_SWORD, count: 1 } },
      { give: { id: B.IRON_INGOT, count: 8 }, receive: { id: B.IRON_PICKAXE, count: 1 } },
      { give: { id: B.GOLD_INGOT, count: 3 }, receive: { id: B.IRON_HELMET, count: 1 } },
      { give: { id: B.PLATINUM_INGOT, count: 2 }, receive: { id: B.PLATINUM_SWORD, count: 1 } },
    ],
  },
  alchemist: {
    name: 'Alma', greeting: 'Magic flows through everything…',
    trades: [
      { give: { id: B.SLIME, count: 3 }, receive: { id: B.POTION_HEALTH, count: 2 } },
      { give: { id: B.GLOW_TULIP, count: 2 }, receive: { id: B.POTION_LIGHT, count: 1 } },
      { give: { id: B.MUSHROOM, count: 5 }, receive: { id: B.POTION_SPEED, count: 1 } },
      { give: { id: B.CRYSTAL, count: 1 }, receive: { id: B.POTION_HEALTH, count: 5 } },
    ],
  },
};

export const TUTORIAL_QUESTS: QuestDef[] = [
  { id: 'q1_wood', title: 'Lumberjack', desc: 'Gather 5 logs from trees.', type: 'gather', targetId: B.OAK_LOG, count: 5, shards: 2 },
  { id: 'q2_stone', title: 'Stone Age', desc: 'Mine 10 stone blocks.', type: 'gather', targetId: B.STONE, count: 10, shards: 2 },
  { id: 'q3_bench', title: 'Handyman', desc: 'Craft a workbench.', type: 'craft', targetId: B.WORKBENCH, count: 1, shards: 2 },
  { id: 'q4_torch', title: 'Let There Be Light', desc: 'Craft 8 torches.', type: 'craft', targetId: B.TORCH, count: 8, shards: 2 },
  { id: 'q5_build', title: 'Home Sweet Home', desc: 'Place 10 planks.', type: 'build', targetId: B.PLANKS, count: 10, shards: 2 },
  { id: 'q6_iron', title: 'Iron Heart', desc: 'Mine 3 iron ore.', type: 'gather', targetId: B.IRON_ORE, count: 3, shards: 5 },
];

export const EXPLORATION_QUESTS: QuestDef[] = [
  { id: 'exp_desert', title: 'Desert Explorer', desc: 'Collect 5 cactus in the desert.', type: 'gather', targetId: B.CACTUS, count: 5, shards: 10 },
  { id: 'exp_snow', title: 'Frozen Wasteland', desc: 'Mine 10 snow blocks.', type: 'gather', targetId: B.SNOW_BLOCK, count: 10, shards: 8 },
  { id: 'exp_jungle', title: 'Jungle Adventure', desc: 'Collect 3 bamboo.', type: 'gather', targetId: B.BAMBOO, count: 3, shards: 10 },
  { id: 'exp_nether', title: 'Nether Explorer', desc: 'Mine 5 hellstone.', type: 'gather', targetId: B.HELLSTONE, count: 5, shards: 15 },
];

export const BOUNTY_QUESTS: QuestDef[] = [
  { id: 'bounty_zombie', title: 'Zombie Slayer', desc: 'Defeat 10 zombies.', type: 'kill', targetId: 'zombie', count: 10, shards: 15, items: [{ id: B.IRON_INGOT, count: 5 }] },
  { id: 'bounty_skeleton', title: 'Bone Collector', desc: 'Defeat 8 skeletons.', type: 'kill', targetId: 'skeleton', count: 8, shards: 20, items: [{ id: B.BONE, count: 10 }] },
  { id: 'bounty_boss', title: 'Boss Hunter', desc: 'Defeat 1 boss.', type: 'boss', count: 1, shards: 50, items: [{ id: B.DIAMOND, count: 3 }] },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_stone', name: 'First Steps', desc: 'Mine 1 stone', type: 'gather', targetId: B.STONE, count: 1, shards: 1 },
  { id: 'iron_miner', name: 'Iron Miner', desc: 'Mine 50 iron ore', type: 'gather', targetId: B.IRON_ORE, count: 50, shards: 5 },
  { id: 'diamond_hunter', name: 'Diamond Hunter', desc: 'Obtain a diamond', type: 'item', targetId: B.DIAMOND, count: 1, shards: 10, items: [{ id: B.DIAMOND_PICKAXE, count: 1 }] },
  { id: 'monster_slayer', name: 'Monster Slayer', desc: 'Defeat 10 monsters', type: 'kill', count: 10, shards: 3 },
  { id: 'boss_defeater', name: 'Boss Defeater', desc: 'Defeat your first boss', type: 'boss', count: 1, shards: 20 },
  { id: 'master_crafter', name: 'Master Crafter', desc: 'Craft 100 items', type: 'craft', count: 100, shards: 10 },
  { id: 'builder', name: 'Builder', desc: 'Place 50 blocks', type: 'build', count: 50, shards: 5 },
  { id: 'farmer', name: 'Farmer', desc: 'Harvest 20 crops', type: 'gather', targetId: B.WHEAT, count: 20, shards: 5 },
  { id: 'fisherman', name: 'Fisherman', desc: 'Catch 10 fish', type: 'gather', targetId: B.FISH, count: 10, shards: 3 },
  { id: 'explorer', name: 'Explorer', desc: 'Visit 3 biomes', type: 'biome', count: 3, shards: 5 },
  { id: 'level_10', name: 'Level 10', desc: 'Reach level 10', type: 'level', count: 10, shards: 10 },
  { id: 'dungeon_delver', name: 'Dungeon Delver', desc: 'Defeat a boss', type: 'boss', count: 1, shards: 15 },
];

export interface SpellDef {
  id: string; name: string; mana: number; cd: number;
  dmg?: number; heal?: number; range?: number;
}

export const SPELLS: SpellDef[] = [
  { id: 'fireball', name: 'Fireball', mana: 15, cd: 1000, dmg: 25, range: 24 },
  { id: 'heal', name: 'Heal', mana: 20, cd: 2000, heal: 30 },
  { id: 'teleport', name: 'Teleport', mana: 30, cd: 3000, range: 10 },
];

export const CROP_DEFS: Record<number, { seeds: number; item: number; heal: number; growTicks: number; name: string }> = {
  [B.WHEAT]: { seeds: B.WHEAT_SEEDS, item: B.WHEAT, heal: 5, growTicks: 300, name: 'Wheat' },
  [B.CARROT]: { seeds: B.CARROT_SEEDS, item: B.CARROT, heal: 8, growTicks: 300, name: 'Carrot' },
  [B.POTATO]: { seeds: B.POTATO_SEEDS, item: B.POTATO, heal: 6, growTicks: 300, name: 'Potato' },
};

export const FISH_TABLE: { id: number; chance: number; heal: number; name: string }[] = [
  { id: B.FISH, chance: 0.60, heal: 10, name: 'Fish' },
  { id: B.SALMON, chance: 0.25, heal: 15, name: 'Salmon' },
  { id: B.TUNA, chance: 0.10, heal: 20, name: 'Tuna' },
  { id: B.CLOWNFISH, chance: 0.05, heal: 12, name: 'Clownfish' },
];

// seeds drop occasionally when breaking grass
export const SEED_DROPS: { id: number; chance: number }[] = [
  { id: B.WHEAT_SEEDS, chance: 0.12 },
  { id: B.CARROT_SEEDS, chance: 0.06 },
  { id: B.POTATO_SEEDS, chance: 0.06 },
];
