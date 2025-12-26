

import { BlockType, Item, ItemType, Recipe, Quest } from './types';

export const TILE_SIZE = 16; 
export const WORLD_WIDTH = 1600; 
export const WORLD_HEIGHT = 1600; 
export const GRAVITY = 0.4; 
export const TERMINAL_VELOCITY = 10;
export const PLAYER_SPEED = 3; 
export const JUMP_FORCE = -7.5; 
export const DAY_LENGTH = 24 * 60; 
export const INVENTORY_SIZE = 30;
export const HOTBAR_SIZE = 9;
export const SAVE_KEY = 'deepamph_save_v33_STABLE'; 
export const BASE_MINING_DELAY = 600; 

// Lighting
export const MAX_LIGHT = 1.0;
export const MIN_LIGHT = 0.05; 
export const LIGHT_DECAY_AIR = 0.05; 
export const LIGHT_DECAY_SOLID = 0.2; 

// XP System
export const XP_VALUES: Record<number, number> = {
    [BlockType.DIRT]: 1,
    [BlockType.STONE]: 2,
    [BlockType.COAL_ORE]: 10,
    [BlockType.IRON_ORE]: 20,
    [BlockType.GOLD_ORE]: 50,
    [BlockType.MITHRIL_ORE]: 100,
    [BlockType.ADAMANTITE_ORE]: 250,
    [BlockType.OAK_LOG]: 5,
    [BlockType.PINE_LOG]: 5,
    [BlockType.BEECH_LOG]: 5,
    [BlockType.SAND]: 1,
    [BlockType.GLOW_TULIP]: 15,
    [BlockType.CHEST]: 25,
    [BlockType.CANDLE]: 5,
    [BlockType.CRYSTAL]: 30,
};

export const SKILL_INFO: Record<string, { maxLevel: number; baseCost: number; desc: string; requires?: string }> = {
    // Gatherer Tree
    miningSpeed: { maxLevel: 10, baseCost: 1, desc: "Reduces mining delay (Essential)" },
    miningLuck: { maxLevel: 5, baseCost: 2, desc: "Chance for double ore drops", requires: 'miningSpeed' },
    
    // Warrior Tree
    strength: { maxLevel: 10, baseCost: 1, desc: "Increases melee damage" },
    defense: { maxLevel: 10, baseCost: 2, desc: "Reduces damage taken", requires: 'strength' },
    
    // Alchemist Tree
    agility: { maxLevel: 5, baseCost: 1, desc: "Increases movement speed" },
    alchemy: { maxLevel: 5, baseCost: 3, desc: "Potions last 20% longer per level", requires: 'agility' },
    brewing: { maxLevel: 3, baseCost: 4, desc: "Chance to craft extra potions", requires: 'alchemy' }
};

export const TUTORIAL_QUESTS: Quest[] = [
    {
        id: 'q1_wood',
        title: 'Lumberjack',
        description: 'Gather 5 Oak Logs from trees.',
        type: 'gather',
        targetId: BlockType.OAK_LOG,
        targetCount: 5,
        rewardShards: 2
    },
    {
        id: 'q2_stone',
        title: 'Stone Age',
        description: 'Mine 10 Stone blocks from the ground.',
        type: 'gather',
        targetId: BlockType.STONE,
        targetCount: 10,
        rewardShards: 2
    },
    {
        id: 'q3_workbench',
        title: 'Handyman',
        description: 'Craft a Workbench to unlock more recipes.',
        type: 'craft',
        targetId: BlockType.WORKBENCH,
        targetCount: 1,
        rewardShards: 2
    },
    {
        id: 'q4_light',
        title: 'Let There Be Light',
        description: 'Craft 8 Torches to explore the dark.',
        type: 'craft',
        targetId: BlockType.TORCH,
        targetCount: 8,
        rewardShards: 2
    },
    {
        id: 'q5_builder',
        title: 'Home Sweet Home',
        description: 'Place 10 Wood Planks to start building a shelter.',
        type: 'build',
        targetId: BlockType.PLANKS,
        targetCount: 10,
        rewardShards: 2
    },
    {
        id: 'q6_iron',
        title: 'Iron Heart',
        description: 'Find and mine 3 Iron Ore.',
        type: 'gather',
        targetId: BlockType.IRON_ORE,
        targetCount: 3,
        rewardShards: 5
    }
];

export const BLOCK_COLORS: Record<number, string> = {
  [BlockType.AIR]: 'transparent',
  [BlockType.DIRT]: '#5d4037', // Richer, darker brown
  [BlockType.GRASS]: '#2e7d32', // Vibrant green
  [BlockType.STONE]: '#455a64', // Deep blue-grey
  
  // Woods
  [BlockType.OAK_LOG]: '#4e342e',
  [BlockType.PINE_LOG]: '#3e2723', 
  [BlockType.BEECH_LOG]: '#6d4c41', 
  [BlockType.SAPLING]: '#66bb6a',
  
  // Leaves
  [BlockType.OAK_LEAVES]: '#1b5e20', 
  [BlockType.PINE_LEAVES]: '#004d40', 
  [BlockType.BEECH_LEAVES]: '#388e3c', 

  [BlockType.SAND]: '#fbc02d', // Saturated Sand
  [BlockType.COAL_ORE]: '#212121',
  [BlockType.IRON_ORE]: '#b0bec5', 
  [BlockType.GOLD_ORE]: '#ffab00', 
  [BlockType.MITHRIL_ORE]: '#00bfa5', // Cyan/Teal
  [BlockType.ADAMANTITE_ORE]: '#7b1fa2', // Purple
  [BlockType.BEDROCK]: '#000000',
  [BlockType.PLANKS]: '#a1887f',
  [BlockType.BRICK]: '#5d4037',
  [BlockType.TORCH]: '#ff6d00',
  
  // Biome
  [BlockType.WATER]: '#29b6f6', 
  [BlockType.VINE]: '#33691e',
  [BlockType.MUSHROOM]: '#c62828',
  [BlockType.GLOW_TULIP]: '#00e5ff',
  [BlockType.STALACTITE]: '#616161',
  [BlockType.STALAGMITE]: '#616161',
  [BlockType.CRYSTAL]: '#e040fb',
  [BlockType.FOSSIL]: '#d7ccc8',
  [BlockType.ALCHEMY_TABLE]: '#512da8',

  // Furniture
  [BlockType.WORKBENCH]: '#5d4037',
  [BlockType.TABLE]: '#6d4c41',
  [BlockType.CHAIR]: '#8d6e63',
  [BlockType.CHEST]: '#795548',
  [BlockType.CANDLE]: '#ffc107',
  [BlockType.DOOR_CLOSED]: '#3e2723',
  [BlockType.DOOR_OPEN]: '#3e2723',

  // Tools Colors
  [BlockType.WOOD_PICKAXE]: '#8d6e63',
  [BlockType.WOOD_SWORD]: '#8d6e63',
  [BlockType.WOOD_AXE]: '#8d6e63',
  [BlockType.STONE_PICKAXE]: '#757575',
  [BlockType.STONE_SWORD]: '#757575',
  [BlockType.IRON_PICKAXE]: '#b0bec5',
  [BlockType.IRON_HELMET]: '#b0bec5',
  [BlockType.IRON_CHEST]: '#b0bec5',
  [BlockType.IRON_LEGS]: '#b0bec5',
  [BlockType.BOW]: '#8d6e63',
};

// Database of Item Definitions
export const ITEM_DEFINITIONS: Record<number, Partial<Item>> = {
  [BlockType.DIRT]: { name: 'Dirt', type: ItemType.BLOCK, placeable: BlockType.DIRT },
  [BlockType.GRASS]: { name: 'Grass', type: ItemType.BLOCK, placeable: BlockType.GRASS },
  [BlockType.STONE]: { name: 'Stone', type: ItemType.MATERIAL, placeable: BlockType.STONE },
  
  [BlockType.OAK_LOG]: { name: 'Oak Log', type: ItemType.MATERIAL, placeable: BlockType.OAK_LOG },
  [BlockType.PINE_LOG]: { name: 'Pine Log', type: ItemType.MATERIAL, placeable: BlockType.PINE_LOG },
  [BlockType.BEECH_LOG]: { name: 'Beech Log', type: ItemType.MATERIAL, placeable: BlockType.BEECH_LOG },
  [BlockType.SAPLING]: { name: 'Sapling', type: ItemType.BLOCK, placeable: BlockType.SAPLING },
  
  [BlockType.OAK_LEAVES]: { name: 'Oak Leaves', type: ItemType.BLOCK, placeable: BlockType.OAK_LEAVES },
  [BlockType.PINE_LEAVES]: { name: 'Pine Leaves', type: ItemType.BLOCK, placeable: BlockType.PINE_LEAVES },
  [BlockType.BEECH_LEAVES]: { name: 'Beech Leaves', type: ItemType.BLOCK, placeable: BlockType.BEECH_LEAVES },

  [BlockType.SAND]: { name: 'Sand', type: ItemType.BLOCK, placeable: BlockType.SAND },
  [BlockType.COAL_ORE]: { name: 'Coal Ore', type: ItemType.BLOCK, placeable: BlockType.COAL_ORE },
  [BlockType.IRON_ORE]: { name: 'Iron Ore', type: ItemType.MATERIAL, placeable: BlockType.IRON_ORE },
  [BlockType.GOLD_ORE]: { name: 'Gold Ore', type: ItemType.MATERIAL, placeable: BlockType.GOLD_ORE },
  [BlockType.MITHRIL_ORE]: { name: 'Mithril Ore', type: ItemType.MATERIAL, placeable: BlockType.MITHRIL_ORE, emission: 5 },
  [BlockType.ADAMANTITE_ORE]: { name: 'Adamantite Ore', type: ItemType.MATERIAL, placeable: BlockType.ADAMANTITE_ORE, emission: 3 },
  [BlockType.CRYSTAL]: { name: 'Crystal', type: ItemType.MATERIAL, placeable: BlockType.CRYSTAL, emission: 10 },
  [BlockType.FOSSIL]: { name: 'Fossil', type: ItemType.MATERIAL },
  
  [BlockType.PLANKS]: { name: 'Wood Planks', type: ItemType.BLOCK, placeable: BlockType.PLANKS },
  [BlockType.BRICK]: { name: 'Stone Bricks', type: ItemType.BLOCK, placeable: BlockType.BRICK },
  [BlockType.TORCH]: { name: 'Torch', type: ItemType.BLOCK, placeable: BlockType.TORCH, emission: 15 },
  [BlockType.WATER]: { name: 'Water Bucket', type: ItemType.MATERIAL }, 
  [BlockType.VINE]: { name: 'Vine', type: ItemType.MATERIAL },
  [BlockType.MUSHROOM]: { name: 'Mushroom', type: ItemType.MATERIAL, placeable: BlockType.MUSHROOM },
  [BlockType.GLOW_TULIP]: { name: 'Glow Tulip', type: ItemType.BLOCK, placeable: BlockType.GLOW_TULIP, emission: 12 },
  [BlockType.STALACTITE]: { name: 'Stalactite', type: ItemType.MATERIAL },
  [BlockType.STALAGMITE]: { name: 'Stalagmite', type: ItemType.MATERIAL },

  // Furniture
  [BlockType.WORKBENCH]: { name: 'Workbench', type: ItemType.FURNITURE, placeable: BlockType.WORKBENCH },
  [BlockType.ALCHEMY_TABLE]: { name: 'Alchemy Table', type: ItemType.FURNITURE, placeable: BlockType.ALCHEMY_TABLE },
  [BlockType.TABLE]: { name: 'Table', type: ItemType.FURNITURE, placeable: BlockType.TABLE },
  [BlockType.CHAIR]: { name: 'Chair', type: ItemType.FURNITURE, placeable: BlockType.CHAIR },
  [BlockType.CHEST]: { name: 'Chest', type: ItemType.FURNITURE, placeable: BlockType.CHEST },
  [BlockType.CANDLE]: { name: 'Candelabra', type: ItemType.FURNITURE, placeable: BlockType.CANDLE, emission: 13 },
  [BlockType.DOOR_CLOSED]: { name: 'Door', type: ItemType.FURNITURE, placeable: BlockType.DOOR_CLOSED },

  // Tools
  [BlockType.WOOD_PICKAXE]: { name: 'Wood Pickaxe', type: ItemType.TOOL, toolType: 'pickaxe', toolPower: 10, damage: 3 },
  [BlockType.WOOD_AXE]: { name: 'Wood Axe', type: ItemType.TOOL, toolType: 'axe', toolPower: 10, damage: 4 },
  [BlockType.WOOD_SWORD]: { name: 'Wood Sword', type: ItemType.WEAPON, toolType: 'sword', damage: 7 },
  [BlockType.BOW]: { name: 'Bow', type: ItemType.WEAPON, toolType: 'none', damage: 6 },
  
  [BlockType.STONE_PICKAXE]: { name: 'Stone Pickaxe', type: ItemType.TOOL, toolType: 'pickaxe', toolPower: 25, damage: 5 },
  [BlockType.STONE_AXE]: { name: 'Stone Axe', type: ItemType.TOOL, toolType: 'axe', toolPower: 25, damage: 6 },
  [BlockType.STONE_SWORD]: { name: 'Stone Sword', type: ItemType.WEAPON, toolType: 'sword', damage: 10 },

  [BlockType.IRON_PICKAXE]: { name: 'Iron Pickaxe', type: ItemType.TOOL, toolType: 'pickaxe', toolPower: 45, damage: 7 },

  // Armor
  [BlockType.WOOD_HELMET]: { name: 'Wood Helmet', type: ItemType.ARMOR, armorSlot: 'head', defense: 2 },
  [BlockType.WOOD_CHEST]: { name: 'Wood Breastplate', type: ItemType.ARMOR, armorSlot: 'body', defense: 3 },
  [BlockType.WOOD_LEGS]: { name: 'Wood Greaves', type: ItemType.ARMOR, armorSlot: 'legs', defense: 2 },

  [BlockType.IRON_HELMET]: { name: 'Iron Helmet', type: ItemType.ARMOR, armorSlot: 'head', defense: 4 },
  [BlockType.IRON_CHEST]: { name: 'Iron Chainmail', type: ItemType.ARMOR, armorSlot: 'body', defense: 5 },
  [BlockType.IRON_LEGS]: { name: 'Iron Greaves', type: ItemType.ARMOR, armorSlot: 'legs', defense: 4 },

  // Consumables / Ingredients
  [BlockType.POTION_HEALTH]: { name: 'Health Potion', type: ItemType.CONSUMABLE, healAmount: 50 },
  [BlockType.POTION_SPEED]: { name: 'Potion of Speed', type: ItemType.CONSUMABLE, effectDuration: 60 },
  [BlockType.POTION_LIGHT]: { name: 'Potion of Light', type: ItemType.CONSUMABLE, effectDuration: 120 },
  [BlockType.CHITIN]: { name: 'Chitin', type: ItemType.MATERIAL },
  [BlockType.SLIME]: { name: 'Slime', type: ItemType.MATERIAL },
  [BlockType.MAGMA_SHELL]: { name: 'Magma Shell', type: ItemType.MATERIAL },
  [BlockType.LEATHER]: { name: 'Leather', type: ItemType.MATERIAL },
};

export const RECIPES: Recipe[] = [
  // Building
  {
    result: { id: BlockType.PLANKS, count: 4 },
    ingredients: [{ id: BlockType.OAK_LOG, count: 1 }],
    category: 'Building'
  },
  {
    result: { id: BlockType.PLANKS, count: 4 },
    ingredients: [{ id: BlockType.PINE_LOG, count: 1 }],
    category: 'Building'
  },
  {
    result: { id: BlockType.PLANKS, count: 4 },
    ingredients: [{ id: BlockType.BEECH_LOG, count: 1 }],
    category: 'Building'
  },
  {
    result: { id: BlockType.BRICK, count: 4 },
    ingredients: [{ id: BlockType.STONE, count: 1 }],
    category: 'Building'
  },
  {
    result: { id: BlockType.TORCH, count: 4 },
    ingredients: [{ id: BlockType.PLANKS, count: 1 }, { id: BlockType.COAL_ORE, count: 1 }],
    category: 'Building'
  },
  // Furniture
  {
    result: { id: BlockType.WORKBENCH, count: 1 },
    ingredients: [{ id: BlockType.PLANKS, count: 10 }],
    category: 'Furniture'
  },
  {
    result: { id: BlockType.ALCHEMY_TABLE, count: 1 },
    ingredients: [{ id: BlockType.PLANKS, count: 10 }, { id: BlockType.GLOW_TULIP, count: 2 }],
    category: 'Furniture'
  },
  {
    result: { id: BlockType.TABLE, count: 1 },
    ingredients: [{ id: BlockType.PLANKS, count: 8 }, { id: BlockType.OAK_LOG, count: 2 }],
    category: 'Furniture'
  },
  {
    result: { id: BlockType.CHAIR, count: 1 },
    ingredients: [{ id: BlockType.PLANKS, count: 4 }],
    category: 'Furniture'
  },
  {
    result: { id: BlockType.CHEST, count: 1 },
    ingredients: [{ id: BlockType.PLANKS, count: 8 }, { id: BlockType.IRON_ORE, count: 1 }],
    category: 'Furniture'
  },
  {
    result: { id: BlockType.CANDLE, count: 1 },
    ingredients: [{ id: BlockType.GOLD_ORE, count: 1 }, { id: BlockType.TORCH, count: 1 }],
    category: 'Furniture'
  },
  {
    result: { id: BlockType.DOOR_CLOSED, count: 1 },
    ingredients: [{ id: BlockType.PLANKS, count: 6 }],
    category: 'Furniture'
  },
  // Tools
  {
    result: { id: BlockType.WOOD_PICKAXE, count: 1 },
    ingredients: [{ id: BlockType.PLANKS, count: 10 }],
    category: 'Tools'
  },
  {
    result: { id: BlockType.WOOD_AXE, count: 1 },
    ingredients: [{ id: BlockType.PLANKS, count: 8 }],
    category: 'Tools'
  },
  {
    result: { id: BlockType.WOOD_SWORD, count: 1 },
    ingredients: [{ id: BlockType.PLANKS, count: 15 }],
    category: 'Tools'
  },
  {
    result: { id: BlockType.BOW, count: 1 },
    ingredients: [{ id: BlockType.PLANKS, count: 10 }, { id: BlockType.VINE, count: 3 }],
    category: 'Tools'
  },
  {
    result: { id: BlockType.STONE_PICKAXE, count: 1 },
    ingredients: [{ id: BlockType.STONE, count: 15 }, { id: BlockType.PLANKS, count: 5 }],
    category: 'Tools'
  },
  {
    result: { id: BlockType.STONE_SWORD, count: 1 },
    ingredients: [{ id: BlockType.STONE, count: 20 }, { id: BlockType.PLANKS, count: 5 }],
    category: 'Tools'
  },
  // Alchemy / Potions
  {
      result: { id: BlockType.POTION_HEALTH, count: 1 },
      ingredients: [{ id: BlockType.MUSHROOM, count: 2 }, { id: BlockType.GLOW_TULIP, count: 1 }],
      requiresStation: BlockType.ALCHEMY_TABLE,
      category: 'Alchemy'
  },
  {
      result: { id: BlockType.POTION_SPEED, count: 1 },
      ingredients: [{ id: BlockType.SLIME, count: 2 }, { id: BlockType.MUSHROOM, count: 1 }],
      requiresStation: BlockType.ALCHEMY_TABLE,
      category: 'Alchemy'
  },
  {
      result: { id: BlockType.POTION_LIGHT, count: 1 },
      ingredients: [{ id: BlockType.GLOW_TULIP, count: 2 }, { id: BlockType.CRYSTAL, count: 1 }],
      requiresStation: BlockType.ALCHEMY_TABLE,
      category: 'Alchemy'
  },
  // Armor
  {
    result: { id: BlockType.WOOD_HELMET, count: 1 },
    ingredients: [{ id: BlockType.OAK_LOG, count: 20 }],
    category: 'Armor'
  },
  {
    result: { id: BlockType.WOOD_CHEST, count: 1 },
    ingredients: [{ id: BlockType.OAK_LOG, count: 30 }],
    category: 'Armor'
  },
  {
    result: { id: BlockType.WOOD_LEGS, count: 1 },
    ingredients: [{ id: BlockType.OAK_LOG, count: 25 }],
    category: 'Armor'
  },
  {
    result: { id: BlockType.IRON_HELMET, count: 1 },
    ingredients: [{ id: BlockType.IRON_ORE, count: 10 }],
    category: 'Armor'
  },
  {
    result: { id: BlockType.IRON_CHEST, count: 1 },
    ingredients: [{ id: BlockType.IRON_ORE, count: 15 }],
    category: 'Armor'
  },
  {
    result: { id: BlockType.IRON_LEGS, count: 1 },
    ingredients: [{ id: BlockType.IRON_ORE, count: 12 }],
    category: 'Armor'
  }
];

export const BLOCK_NAMES: Record<number, string> = Object.keys(ITEM_DEFINITIONS).reduce((acc, key) => {
  const k = parseInt(key);
  acc[k] = ITEM_DEFINITIONS[k].name || 'Unknown';
  return acc;
}, {} as Record<number, string>);

export const isSolid = (block: number): boolean => {
  return block !== BlockType.AIR && block !== BlockType.TORCH && block !== BlockType.WATER && block !== BlockType.VINE && block !== BlockType.MUSHROOM && block !== BlockType.GLOW_TULIP && block !== BlockType.CANDLE && block !== BlockType.WORKBENCH && block !== BlockType.TABLE && block !== BlockType.CHAIR && block !== BlockType.CHEST && block !== BlockType.STALACTITE && block !== BlockType.STALAGMITE && block !== BlockType.DOOR_OPEN && block !== BlockType.SAPLING && block !== BlockType.ALCHEMY_TABLE && block < 100;
};

export const getItemDef = (id: number) => ITEM_DEFINITIONS[id] || { name: 'Unknown', type: ItemType.MATERIAL };

// Mob Stats
export const MOB_STATS = {
    firefly: { hp: 1, damage: 0, speed: 0.5 },
    rabbit: { hp: 10, damage: 0, speed: 0.8 },
    bat: { hp: 20, damage: 3, speed: 1.5 },
    snail: { hp: 30, damage: 2, speed: 0.2 },
    crab: { hp: 60, damage: 8, speed: 0.8 },
    beetle: { hp: 120, damage: 15, speed: 1.2 },
};

// Loot Tables
export const LOOT_TABLES: Record<string | number, { itemId: number; chance: number; min: number; max: number }[]> = {
    // Mobs
    'rabbit': [
        { itemId: BlockType.LEATHER, chance: 0.1, min: 1, max: 1 }
    ],
    'bat': [
        { itemId: BlockType.LEATHER, chance: 0.5, min: 1, max: 2 }
    ],
    'firefly': [
        { itemId: BlockType.GLOW_TULIP, chance: 0.05, min: 1, max: 1 }
    ],
    'snail': [
        { itemId: BlockType.SLIME, chance: 0.8, min: 1, max: 3 },
        { itemId: BlockType.MUSHROOM, chance: 0.3, min: 1, max: 2 }
    ],
    'crab': [
        { itemId: BlockType.CHITIN, chance: 0.7, min: 1, max: 2 },
        { itemId: BlockType.SAND, chance: 0.5, min: 2, max: 5 }
    ],
    'beetle': [
        { itemId: BlockType.MAGMA_SHELL, chance: 0.8, min: 1, max: 2 },
        { itemId: BlockType.COAL_ORE, chance: 0.5, min: 2, max: 4 },
        { itemId: BlockType.ADAMANTITE_ORE, chance: 0.1, min: 1, max: 1 }
    ],
    
    // Blocks (Chests)
    [BlockType.CHEST]: [
        { itemId: BlockType.GOLD_ORE, chance: 0.8, min: 2, max: 8 },
        { itemId: BlockType.IRON_ORE, chance: 0.8, min: 2, max: 8 },
        { itemId: BlockType.POTION_HEALTH, chance: 0.5, min: 1, max: 3 },
        { itemId: BlockType.POTION_SPEED, chance: 0.3, min: 1, max: 2 },
        { itemId: BlockType.TORCH, chance: 0.9, min: 5, max: 15 },
        { itemId: BlockType.IRON_SWORD, chance: 0.1, min: 1, max: 1 },
        { itemId: BlockType.BOW, chance: 0.1, min: 1, max: 1 }
    ]
};
