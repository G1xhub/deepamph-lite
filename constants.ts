

import { BlockType, Item, ItemType, Recipe, Quest, SmeltingRecipe, Achievement } from './types';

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
    [BlockType.DIAMOND_ORE]: 300,
    [BlockType.PLATINUM_ORE]: 200,
    [BlockType.OBSIDIAN]: 150,
    [BlockType.DIAMOND]: 50,
    [BlockType.PLATINUM_INGOT]: 30,
    [BlockType.IRON_INGOT]: 15,
    [BlockType.GOLD_INGOT]: 25,
    [BlockType.LAPIS_LAZULI]: 20,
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

// Spell Definitions
export const SPELL_DEFINITIONS = {
    fireball: { id: 'fireball', name: 'Fireball', manaCost: 15, cooldown: 60, damage: 25, range: 200 },
    heal: { id: 'heal', name: 'Heal', manaCost: 20, cooldown: 120, healAmount: 30 },
    teleport: { id: 'teleport', name: 'Teleport', manaCost: 30, cooldown: 180, range: 150 }
};

// Enchantment Definitions
export const ENCHANTMENT_DEFINITIONS: Record<string, { name: string; applicableTo: 'tool' | 'weapon' | 'armor' | 'all'; maxLevel: number; costPerLevel: number; description: string }> = {
    efficiency: { name: 'Efficiency', applicableTo: 'tool', maxLevel: 5, costPerLevel: 3, description: 'Increases mining speed' },
    fortune: { name: 'Fortune', applicableTo: 'tool', maxLevel: 3, costPerLevel: 5, description: 'Chance for extra drops' },
    unbreaking: { name: 'Unbreaking', applicableTo: 'tool', maxLevel: 3, costPerLevel: 4, description: 'Reduces durability loss' },
    sharpness: { name: 'Sharpness', applicableTo: 'weapon', maxLevel: 5, costPerLevel: 3, description: 'Increases damage' },
    knockback: { name: 'Knockback', applicableTo: 'weapon', maxLevel: 2, costPerLevel: 4, description: 'Knocks enemies back' },
    fireAspect: { name: 'Fire Aspect', applicableTo: 'weapon', maxLevel: 2, costPerLevel: 6, description: 'Sets enemies on fire' },
    protection: { name: 'Protection', applicableTo: 'armor', maxLevel: 4, costPerLevel: 4, description: 'Reduces damage taken' },
    thorns: { name: 'Thorns', applicableTo: 'armor', maxLevel: 3, costPerLevel: 5, description: 'Damages attackers' },
    featherFalling: { name: 'Feather Falling', applicableTo: 'armor', maxLevel: 4, costPerLevel: 3, description: 'Reduces fall damage' },
};

// Achievement Definitions
export const ACHIEVEMENT_DEFINITIONS: Achievement[] = [
  {
    id: 'first_stone',
    name: 'First Steps',
    description: 'Mine your first stone block',
    category: 'mining',
    requirement: { type: 'gather', targetId: BlockType.STONE, count: 1 },
    reward: { wisdomShards: 1 },
    unlocked: false
  },
  {
    id: 'iron_miner',
    name: 'Iron Miner',
    description: 'Mine 50 Iron Ore',
    category: 'mining',
    requirement: { type: 'gather', targetId: BlockType.IRON_ORE, count: 50 },
    reward: { wisdomShards: 5 },
    unlocked: false
  },
  {
    id: 'diamond_hunter',
    name: 'Diamond Hunter',
    description: 'Find your first Diamond',
    category: 'mining',
    requirement: { type: 'gather', targetId: BlockType.DIAMOND, count: 1 },
    reward: { wisdomShards: 10, itemId: BlockType.DIAMOND_PICKAXE, itemCount: 1 },
    unlocked: false
  },
  {
    id: 'monster_slayer',
    name: 'Monster Slayer',
    description: 'Defeat 10 monsters',
    category: 'combat',
    requirement: { type: 'kill', count: 10 },
    reward: { wisdomShards: 3 },
    unlocked: false
  },
  {
    id: 'boss_defeater',
    name: 'Boss Defeater',
    description: 'Defeat your first boss',
    category: 'combat',
    requirement: { type: 'defeat_boss', count: 1 },
    reward: { wisdomShards: 20 },
    unlocked: false
  },
  {
    id: 'master_crafter',
    name: 'Master Crafter',
    description: 'Craft 100 items',
    category: 'crafting',
    requirement: { type: 'craft', count: 100 },
    reward: { wisdomShards: 10 },
    unlocked: false
  },
  {
    id: 'builder',
    name: 'Builder',
    description: 'Place 50 blocks',
    category: 'building',
    requirement: { type: 'build', count: 50 },
    reward: { wisdomShards: 5 },
    unlocked: false
  },
  {
    id: 'farmer',
    name: 'Farmer',
    description: 'Harvest 20 crops',
    category: 'farming',
    requirement: { type: 'gather', targetId: BlockType.WHEAT, count: 20 },
    reward: { wisdomShards: 5 },
    unlocked: false
  },
  {
    id: 'fisherman',
    name: 'Fisherman',
    description: 'Catch 10 fish',
    category: 'fishing',
    requirement: { type: 'gather', targetId: BlockType.FISH, count: 10 },
    reward: { wisdomShards: 3 },
    unlocked: false
  },
  {
    id: 'explorer',
    name: 'Explorer',
    description: 'Visit 3 different biomes',
    category: 'exploration',
    requirement: { type: 'visit_biome', count: 3 },
    reward: { wisdomShards: 5 },
    unlocked: false
  },
  {
    id: 'level_10',
    name: 'Level 10',
    description: 'Reach level 10',
    category: 'general',
    requirement: { type: 'reach_level', count: 10 },
    reward: { wisdomShards: 10 },
    unlocked: false
  },
  {
    id: 'dungeon_delver',
    name: 'Dungeon Delver',
    description: 'Clear your first dungeon',
    category: 'exploration',
    requirement: { type: 'defeat_boss', count: 1 },
    reward: { wisdomShards: 15 },
    unlocked: false
  }
];

export const TUTORIAL_QUESTS: Quest[] = [
    {
        id: 'q1_wood',
        title: 'Lumberjack',
        description: 'Gather 5 Oak Logs from trees.',
        type: 'gather',
        targetId: BlockType.OAK_LOG,
        targetCount: 5,
        rewardShards: 2,
        questChain: 'q2_stone',
        difficulty: 'easy'
    },
    {
        id: 'q2_stone',
        title: 'Stone Age',
        description: 'Mine 10 Stone blocks from the ground.',
        type: 'gather',
        targetId: BlockType.STONE,
        targetCount: 10,
        rewardShards: 2,
        questChain: 'q3_workbench',
        difficulty: 'easy'
    },
    {
        id: 'q3_workbench',
        title: 'Handyman',
        description: 'Craft a Workbench to unlock more recipes.',
        type: 'craft',
        targetId: BlockType.WORKBENCH,
        targetCount: 1,
        rewardShards: 2,
        questChain: 'q4_light',
        difficulty: 'easy'
    },
    {
        id: 'q4_light',
        title: 'Let There Be Light',
        description: 'Craft 8 Torches to explore the dark.',
        type: 'craft',
        targetId: BlockType.TORCH,
        targetCount: 8,
        rewardShards: 2,
        questChain: 'q5_builder',
        difficulty: 'easy'
    },
    {
        id: 'q5_builder',
        title: 'Home Sweet Home',
        description: 'Place 10 Wood Planks to start building a shelter.',
        type: 'build',
        targetId: BlockType.PLANKS,
        targetCount: 10,
        rewardShards: 2,
        questChain: 'q6_iron',
        difficulty: 'easy'
    },
    {
        id: 'q6_iron',
        title: 'Iron Heart',
        description: 'Find and mine 3 Iron Ore.',
        type: 'gather',
        targetId: BlockType.IRON_ORE,
        targetCount: 3,
        rewardShards: 5,
        difficulty: 'medium'
    }
];

// Exploration Quests
export const EXPLORATION_QUESTS: Quest[] = [
    {
        id: 'explore_desert',
        title: 'Desert Explorer',
        description: 'Visit the Desert biome and collect 5 Cactus.',
        type: 'explore',
        targetId: 'desert',
        targetCount: 5,
        rewardShards: 10,
        difficulty: 'medium'
    },
    {
        id: 'explore_snow',
        title: 'Frozen Wasteland',
        description: 'Explore the Snow biome and mine 10 Snow Blocks.',
        type: 'gather',
        targetId: BlockType.SNOW_BLOCK,
        targetCount: 10,
        rewardShards: 8,
        difficulty: 'medium'
    },
    {
        id: 'explore_jungle',
        title: 'Jungle Adventure',
        description: 'Venture into the Jungle and collect 3 Bamboo.',
        type: 'gather',
        targetId: BlockType.BAMBOO,
        targetCount: 3,
        rewardShards: 10,
        difficulty: 'medium'
    },
    {
        id: 'explore_nether',
        title: 'Nether Explorer',
        description: 'Brave the Nether and collect 5 Netherrack.',
        type: 'gather',
        targetId: BlockType.HELLSTONE,
        targetCount: 5,
        rewardShards: 15,
        difficulty: 'hard'
    }
];

// Bounty Quests (Combat-focused)
export const BOUNTY_QUESTS: Quest[] = [
    {
        id: 'bounty_zombie',
        title: 'Zombie Slayer',
        description: 'Defeat 10 Zombies.',
        type: 'kill',
        targetId: 'zombie',
        targetCount: 10,
        rewardShards: 15,
        rewardItems: [{ id: BlockType.IRON_INGOT, count: 5 }],
        isBounty: true,
        difficulty: 'medium'
    },
    {
        id: 'bounty_skeleton',
        title: 'Bone Collector',
        description: 'Defeat 8 Skeletons.',
        type: 'kill',
        targetId: 'skeleton',
        targetCount: 8,
        rewardShards: 20,
        rewardItems: [{ id: BlockType.BONE, count: 10 }],
        isBounty: true,
        difficulty: 'hard'
    },
    {
        id: 'bounty_boss',
        title: 'Boss Hunter',
        description: 'Defeat 1 Boss.',
        type: 'kill',
        targetId: 'boss',
        targetCount: 1,
        rewardShards: 50,
        rewardItems: [{ id: BlockType.DIAMOND, count: 3 }],
        isBounty: true,
        difficulty: 'expert'
    }
];

// Daily Quests
export const generateDailyQuests = (): Quest[] => {
    const today = new Date();
    const seed = today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate();
    const rng = (seed: number) => {
        let value = seed;
        return () => {
            value = (value * 9301 + 49297) % 233280;
            return value / 233280;
        };
    };
    const random = rng(seed);
    
    const dailyQuests: Quest[] = [
        {
            id: `daily_${seed}_1`,
            title: 'Daily Mining',
            description: 'Mine 20 blocks of any type.',
            type: 'gather',
            targetId: BlockType.STONE,
            targetCount: 20,
            rewardShards: 5,
            isDaily: true,
            expiresAt: today.setHours(24, 0, 0, 0),
            difficulty: 'easy'
        },
        {
            id: `daily_${seed}_2`,
            title: 'Daily Crafting',
            description: 'Craft 5 items.',
            type: 'craft',
            targetCount: 5,
            rewardShards: 5,
            isDaily: true,
            expiresAt: today.setHours(24, 0, 0, 0),
            difficulty: 'easy'
        },
        {
            id: `daily_${seed}_3`,
            title: 'Daily Combat',
            description: 'Defeat 5 monsters.',
            type: 'kill',
            targetCount: 5,
            rewardShards: 8,
            isDaily: true,
            expiresAt: today.setHours(24, 0, 0, 0),
            difficulty: 'medium'
        }
    ];
    
    return dailyQuests;
};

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
  [BlockType.CHARCOAL]: '#212121',
  [BlockType.IRON_ORE]: '#b0bec5', 
  [BlockType.GOLD_ORE]: '#ffab00', 
  [BlockType.MITHRIL_ORE]: '#00bfa5', // Cyan/Teal
  [BlockType.ADAMANTITE_ORE]: '#7b1fa2', // Purple
  [BlockType.BEDROCK]: '#000000',
  [BlockType.PLANKS]: '#a1887f',
  [BlockType.BRICK]: '#5d4037',
  [BlockType.TORCH]: '#ff6d00',
  
  // New Ores & Materials
  [BlockType.DIAMOND_ORE]: '#00e5ff', // Bright cyan
  [BlockType.PLATINUM_ORE]: '#e5e5e5', // Silver-white
  [BlockType.OBSIDIAN]: '#1a1a2e', // Dark purple-black
  [BlockType.GLASS]: '#b3e5fc', // Light blue
  [BlockType.ICE]: '#e0f7fa', // Very light blue
  [BlockType.SNOW]: '#ffffff', // White
  [BlockType.DIAMOND]: '#00e5ff',
  [BlockType.IRON_INGOT]: '#b0bec5',
  [BlockType.GOLD_INGOT]: '#ffab00',
  [BlockType.PLATINUM_INGOT]: '#e5e5e5',
  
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
  [BlockType.ANVIL]: '#424242',
  [BlockType.FURNACE]: '#616161',
  [BlockType.ENCHANTING_TABLE]: '#6a1b9a',

  // Tools Colors
  [BlockType.WOOD_PICKAXE]: '#8d6e63',
  [BlockType.WOOD_SWORD]: '#8d6e63',
  [BlockType.WOOD_AXE]: '#8d6e63',
  [BlockType.STONE_PICKAXE]: '#757575',
  [BlockType.STONE_SWORD]: '#757575',
  [BlockType.IRON_PICKAXE]: '#b0bec5',
  [BlockType.IRON_AXE]: '#b0bec5',
  [BlockType.IRON_SWORD]: '#b0bec5',
  [BlockType.DIAMOND_PICKAXE]: '#00e5ff',
  [BlockType.DIAMOND_AXE]: '#00e5ff',
  [BlockType.PLATINUM_SWORD]: '#e5e5e5',
  [BlockType.OBSIDIAN_AXE]: '#1a1a2e',
  [BlockType.IRON_HELMET]: '#b0bec5',
  [BlockType.IRON_CHEST]: '#b0bec5',
  [BlockType.IRON_LEGS]: '#b0bec5',
  [BlockType.DIAMOND_HELMET]: '#00e5ff',
  [BlockType.DIAMOND_CHEST]: '#00e5ff',
  [BlockType.DIAMOND_LEGS]: '#00e5ff',
  [BlockType.PLATINUM_HELMET]: '#e5e5e5',
  [BlockType.PLATINUM_CHEST]: '#e5e5e5',
  [BlockType.PLATINUM_LEGS]: '#e5e5e5',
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
  [BlockType.CHARCOAL]: { name: 'Charcoal', type: ItemType.MATERIAL },
  
  // New Materials
  [BlockType.DIAMOND_ORE]: { name: 'Diamond Ore', type: ItemType.MATERIAL, placeable: BlockType.DIAMOND_ORE },
  [BlockType.PLATINUM_ORE]: { name: 'Platinum Ore', type: ItemType.MATERIAL, placeable: BlockType.PLATINUM_ORE },
  [BlockType.OBSIDIAN]: { name: 'Obsidian', type: ItemType.BLOCK, placeable: BlockType.OBSIDIAN },
  [BlockType.GLASS]: { name: 'Glass', type: ItemType.BLOCK, placeable: BlockType.GLASS },
  [BlockType.ICE]: { name: 'Ice', type: ItemType.BLOCK, placeable: BlockType.ICE },
  [BlockType.SNOW]: { name: 'Snow', type: ItemType.BLOCK, placeable: BlockType.SNOW },
  [BlockType.SILK]: { name: 'Silk', type: ItemType.MATERIAL },
  [BlockType.FEATHER]: { name: 'Feather', type: ItemType.MATERIAL },
  [BlockType.BONE]: { name: 'Bone', type: ItemType.MATERIAL },
  [BlockType.IRON_INGOT]: { name: 'Iron Ingot', type: ItemType.MATERIAL },
  [BlockType.GOLD_INGOT]: { name: 'Gold Ingot', type: ItemType.MATERIAL },
  [BlockType.PLATINUM_INGOT]: { name: 'Platinum Ingot', type: ItemType.MATERIAL },
  [BlockType.DIAMOND]: { name: 'Diamond', type: ItemType.MATERIAL },
  
  // New Furniture
  [BlockType.ANVIL]: { name: 'Anvil', type: ItemType.FURNITURE, placeable: BlockType.ANVIL },
  [BlockType.FURNACE]: { name: 'Furnace', type: ItemType.FURNITURE, placeable: BlockType.FURNACE },
  [BlockType.ENCHANTING_TABLE]: { name: 'Enchanting Table', type: ItemType.FURNITURE, placeable: BlockType.ENCHANTING_TABLE },
  
  // Farming
  [BlockType.FARMLAND]: { name: 'Farmland', type: ItemType.BLOCK, placeable: BlockType.FARMLAND },
  [BlockType.WHEAT_SEEDS]: { name: 'Wheat Seeds', type: ItemType.MATERIAL, placeable: BlockType.WHEAT_SEEDS },
  [BlockType.WHEAT]: { name: 'Wheat', type: ItemType.CONSUMABLE, healAmount: 5 },
  [BlockType.CARROT_SEEDS]: { name: 'Carrot Seeds', type: ItemType.MATERIAL, placeable: BlockType.CARROT_SEEDS },
  [BlockType.CARROT]: { name: 'Carrot', type: ItemType.CONSUMABLE, healAmount: 8 },
  [BlockType.POTATO_SEEDS]: { name: 'Potato Seeds', type: ItemType.MATERIAL, placeable: BlockType.POTATO_SEEDS },
  [BlockType.POTATO]: { name: 'Potato', type: ItemType.CONSUMABLE, healAmount: 6 },
  
  // New Biome Blocks
  [BlockType.CACTUS]: { name: 'Cactus', type: ItemType.BLOCK, placeable: BlockType.CACTUS },
  [BlockType.SNOW_BLOCK]: { name: 'Snow Block', type: ItemType.BLOCK, placeable: BlockType.SNOW_BLOCK },
  [BlockType.CORAL]: { name: 'Coral', type: ItemType.BLOCK, placeable: BlockType.CORAL },
  [BlockType.SEAWEED]: { name: 'Seaweed', type: ItemType.MATERIAL },
  [BlockType.HELLSTONE]: { name: 'Hellstone', type: ItemType.BLOCK, placeable: BlockType.HELLSTONE },
  [BlockType.SOUL_SAND]: { name: 'Soul Sand', type: ItemType.BLOCK, placeable: BlockType.SOUL_SAND },
  [BlockType.LAVA]: { name: 'Lava', type: ItemType.BLOCK, placeable: BlockType.LAVA },
  [BlockType.JUNGLE_LOG]: { name: 'Jungle Log', type: ItemType.MATERIAL, placeable: BlockType.JUNGLE_LOG },
  [BlockType.JUNGLE_LEAVES]: { name: 'Jungle Leaves', type: ItemType.BLOCK, placeable: BlockType.JUNGLE_LEAVES },
  [BlockType.BAMBOO]: { name: 'Bamboo', type: ItemType.MATERIAL, placeable: BlockType.BAMBOO },
  [BlockType.GUNPOWDER]: { name: 'Gunpowder', type: ItemType.MATERIAL },
  [BlockType.ENDER_PEARL]: { name: 'Ender Pearl', type: ItemType.MATERIAL },
  [BlockType.GHAST_TEAR]: { name: 'Ghast Tear', type: ItemType.MATERIAL },
  [BlockType.LAPIS_LAZULI]: { name: 'Lapis Lazuli', type: ItemType.MATERIAL },
  [BlockType.DUNGEON_BRICK]: { name: 'Dungeon Brick', type: ItemType.BLOCK, placeable: BlockType.DUNGEON_BRICK },
  [BlockType.DUNGEON_DOOR]: { name: 'Dungeon Door', type: ItemType.BLOCK, placeable: BlockType.DUNGEON_DOOR },
  [BlockType.DUNGEON_CHEST]: { name: 'Dungeon Chest', type: ItemType.FURNITURE, placeable: BlockType.DUNGEON_CHEST },
  [BlockType.PORTAL_FRAME]: { name: 'Portal Frame', type: ItemType.BLOCK, placeable: BlockType.PORTAL_FRAME },
  [BlockType.PORTAL]: { name: 'Portal', type: ItemType.BLOCK, placeable: BlockType.PORTAL },
  [BlockType.ENDER_PORTAL_FRAME]: { name: 'Ender Portal Frame', type: ItemType.BLOCK, placeable: BlockType.ENDER_PORTAL_FRAME },
  
  // New Tools
  [BlockType.SHOVEL]: { name: 'Shovel', type: ItemType.TOOL, toolType: 'none', toolPower: 20, damage: 3 },
  [BlockType.HOE]: { name: 'Hoe', type: ItemType.TOOL, toolType: 'none', toolPower: 15, damage: 2 },
  
  // New Armor - Chainmail
  [BlockType.CHAINMAIL_HELMET]: { name: 'Chainmail Helmet', type: ItemType.ARMOR, armorSlot: 'head', defense: 3 },
  [BlockType.CHAINMAIL_CHEST]: { name: 'Chainmail Chestplate', type: ItemType.ARMOR, armorSlot: 'body', defense: 5 },
  [BlockType.CHAINMAIL_LEGS]: { name: 'Chainmail Greaves', type: ItemType.ARMOR, armorSlot: 'legs', defense: 3 },
  
  // New Armor - Leather
  [BlockType.LEATHER_HELMET]: { name: 'Leather Helmet', type: ItemType.ARMOR, armorSlot: 'head', defense: 1 },
  [BlockType.LEATHER_CHEST]: { name: 'Leather Chestplate', type: ItemType.ARMOR, armorSlot: 'body', defense: 2 },
  [BlockType.LEATHER_LEGS]: { name: 'Leather Greaves', type: ItemType.ARMOR, armorSlot: 'legs', defense: 1 },
  
  // New Armor - Netherite
  [BlockType.NETHERITE_HELMET]: { name: 'Netherite Helmet', type: ItemType.ARMOR, armorSlot: 'head', defense: 10 },
  [BlockType.NETHERITE_CHEST]: { name: 'Netherite Chestplate', type: ItemType.ARMOR, armorSlot: 'body', defense: 12 },
  [BlockType.NETHERITE_LEGS]: { name: 'Netherite Greaves', type: ItemType.ARMOR, armorSlot: 'legs', defense: 10 },
  
  // New Weapons & Tools - Netherite
  [BlockType.NETHERITE_SWORD]: { name: 'Netherite Sword', type: ItemType.WEAPON, toolType: 'sword', damage: 25 },
  [BlockType.NETHERITE_PICKAXE]: { name: 'Netherite Pickaxe', type: ItemType.TOOL, toolType: 'pickaxe', toolPower: 100, damage: 15 },
  [BlockType.NETHERITE_AXE]: { name: 'Netherite Axe', type: ItemType.TOOL, toolType: 'axe', toolPower: 100, damage: 16 },
  
  // Food Items
  [BlockType.BREAD]: { name: 'Bread', type: ItemType.CONSUMABLE, healAmount: 8 },
  [BlockType.COOKED_FISH]: { name: 'Cooked Fish', type: ItemType.CONSUMABLE, healAmount: 15 },
  [BlockType.COOKED_SALMON]: { name: 'Cooked Salmon', type: ItemType.CONSUMABLE, healAmount: 20 },
  [BlockType.APPLE]: { name: 'Apple', type: ItemType.CONSUMABLE, healAmount: 5 },
  [BlockType.GOLDEN_APPLE]: { name: 'Golden Apple', type: ItemType.CONSUMABLE, healAmount: 30 },
  
  // Potions & Scrolls
  [BlockType.POTION_STRENGTH]: { name: 'Strength Potion', type: ItemType.CONSUMABLE, healAmount: 0, effectDuration: 300 },
  [BlockType.POTION_INVISIBILITY]: { name: 'Invisibility Potion', type: ItemType.CONSUMABLE, healAmount: 0, effectDuration: 180 },
  [BlockType.SCROLL_TELEPORT]: { name: 'Teleport Scroll', type: ItemType.MATERIAL },
  [BlockType.SCROLL_FIREBALL]: { name: 'Fireball Scroll', type: ItemType.MATERIAL },
  [BlockType.BREWING_STAND]: { name: 'Brewing Stand', type: ItemType.FURNITURE, placeable: BlockType.BREWING_STAND },
  [BlockType.SMITHING_TABLE]: { name: 'Smithing Table', type: ItemType.FURNITURE, placeable: BlockType.SMITHING_TABLE },
  [BlockType.LOOM]: { name: 'Loom', type: ItemType.FURNITURE, placeable: BlockType.LOOM },
  [BlockType.CARTOGRAPHY_TABLE]: { name: 'Cartography Table', type: ItemType.FURNITURE, placeable: BlockType.CARTOGRAPHY_TABLE },
  [BlockType.BLAZE_ROD]: { name: 'Blaze Rod', type: ItemType.MATERIAL },
  [BlockType.STRING]: { name: 'String', type: ItemType.MATERIAL },
  [BlockType.PAPER]: { name: 'Paper', type: ItemType.MATERIAL },
  [BlockType.COBBLESTONE]: { name: 'Cobblestone', type: ItemType.BLOCK, placeable: BlockType.COBBLESTONE },
  
  // Fishing
  [BlockType.FISHING_ROD]: { name: 'Fishing Rod', type: ItemType.TOOL, toolType: 'none', damage: 1 },
  [BlockType.FISH]: { name: 'Fish', type: ItemType.CONSUMABLE, healAmount: 10 },
  [BlockType.SALMON]: { name: 'Salmon', type: ItemType.CONSUMABLE, healAmount: 15 },
  [BlockType.TUNA]: { name: 'Tuna', type: ItemType.CONSUMABLE, healAmount: 20 },
  [BlockType.CLOWNFISH]: { name: 'Clownfish', type: ItemType.CONSUMABLE, healAmount: 12 },
  
  // New Tools
  [BlockType.DIAMOND_PICKAXE]: { name: 'Diamond Pickaxe', type: ItemType.TOOL, toolType: 'pickaxe', toolPower: 80, damage: 12 },
  [BlockType.DIAMOND_AXE]: { name: 'Diamond Axe', type: ItemType.TOOL, toolType: 'axe', toolPower: 80, damage: 13 },
  [BlockType.PLATINUM_SWORD]: { name: 'Platinum Sword', type: ItemType.WEAPON, toolType: 'sword', damage: 18 },
  [BlockType.OBSIDIAN_AXE]: { name: 'Obsidian Axe', type: ItemType.TOOL, toolType: 'axe', toolPower: 70, damage: 11 },
  [BlockType.IRON_AXE]: { name: 'Iron Axe', type: ItemType.TOOL, toolType: 'axe', toolPower: 45, damage: 8 },
  [BlockType.IRON_SWORD]: { name: 'Iron Sword', type: ItemType.WEAPON, toolType: 'sword', damage: 15 },
  
  // New Armor
  [BlockType.DIAMOND_HELMET]: { name: 'Diamond Helmet', type: ItemType.ARMOR, armorSlot: 'head', defense: 8 },
  [BlockType.DIAMOND_CHEST]: { name: 'Diamond Chestplate', type: ItemType.ARMOR, armorSlot: 'body', defense: 10 },
  [BlockType.DIAMOND_LEGS]: { name: 'Diamond Greaves', type: ItemType.ARMOR, armorSlot: 'legs', defense: 8 },
  [BlockType.PLATINUM_HELMET]: { name: 'Platinum Helmet', type: ItemType.ARMOR, armorSlot: 'head', defense: 6 },
  [BlockType.PLATINUM_CHEST]: { name: 'Platinum Chestplate', type: ItemType.ARMOR, armorSlot: 'body', defense: 8 },
  [BlockType.PLATINUM_LEGS]: { name: 'Platinum Greaves', type: ItemType.ARMOR, armorSlot: 'legs', defense: 6 },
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
  },
  // New Tools
  {
    result: { id: BlockType.IRON_AXE, count: 1 },
    ingredients: [{ id: BlockType.IRON_INGOT, count: 3 }, { id: BlockType.PLANKS, count: 2 }],
    category: 'Tools'
  },
  {
    result: { id: BlockType.IRON_SWORD, count: 1 },
    ingredients: [{ id: BlockType.IRON_INGOT, count: 5 }, { id: BlockType.PLANKS, count: 2 }],
    category: 'Tools'
  },
  {
    result: { id: BlockType.DIAMOND_PICKAXE, count: 1 },
    ingredients: [{ id: BlockType.DIAMOND, count: 3 }, { id: BlockType.PLANKS, count: 2 }],
    category: 'Tools'
  },
  {
    result: { id: BlockType.DIAMOND_AXE, count: 1 },
    ingredients: [{ id: BlockType.DIAMOND, count: 3 }, { id: BlockType.PLANKS, count: 2 }],
    category: 'Tools'
  },
  {
    result: { id: BlockType.PLATINUM_SWORD, count: 1 },
    ingredients: [{ id: BlockType.PLATINUM_INGOT, count: 5 }, { id: BlockType.PLANKS, count: 2 }],
    category: 'Tools'
  },
  {
    result: { id: BlockType.OBSIDIAN_AXE, count: 1 },
    ingredients: [{ id: BlockType.OBSIDIAN, count: 3 }, { id: BlockType.PLANKS, count: 2 }],
    category: 'Tools'
  },
  // New Armor
  {
    result: { id: BlockType.DIAMOND_HELMET, count: 1 },
    ingredients: [{ id: BlockType.DIAMOND, count: 5 }],
    category: 'Armor'
  },
  {
    result: { id: BlockType.DIAMOND_CHEST, count: 1 },
    ingredients: [{ id: BlockType.DIAMOND, count: 8 }],
    category: 'Armor'
  },
  {
    result: { id: BlockType.DIAMOND_LEGS, count: 1 },
    ingredients: [{ id: BlockType.DIAMOND, count: 7 }],
    category: 'Armor'
  },
  {
    result: { id: BlockType.PLATINUM_HELMET, count: 1 },
    ingredients: [{ id: BlockType.PLATINUM_INGOT, count: 5 }],
    category: 'Armor'
  },
  {
    result: { id: BlockType.PLATINUM_CHEST, count: 1 },
    ingredients: [{ id: BlockType.PLATINUM_INGOT, count: 8 }],
    category: 'Armor'
  },
  {
    result: { id: BlockType.PLATINUM_LEGS, count: 1 },
    ingredients: [{ id: BlockType.PLATINUM_INGOT, count: 7 }],
    category: 'Armor'
  },
  // New Furniture
  {
    result: { id: BlockType.ANVIL, count: 1 },
    ingredients: [{ id: BlockType.IRON_INGOT, count: 5 }],
    category: 'Furniture'
  },
  {
    result: { id: BlockType.FURNACE, count: 1 },
    ingredients: [{ id: BlockType.STONE, count: 8 }, { id: BlockType.IRON_ORE, count: 1 }],
    category: 'Furniture'
  },
  {
    result: { id: BlockType.ENCHANTING_TABLE, count: 1 },
    ingredients: [{ id: BlockType.PLANKS, count: 4 }, { id: BlockType.DIAMOND, count: 2 }, { id: BlockType.LEATHER, count: 2 }],
    category: 'Furniture'
  },
  // Furnace Recipes (Smelting)
  {
    result: { id: BlockType.IRON_INGOT, count: 1 },
    ingredients: [{ id: BlockType.IRON_ORE, count: 1 }, { id: BlockType.COAL_ORE, count: 1 }],
    requiresStation: BlockType.FURNACE,
    category: 'Misc'
  },
  {
    result: { id: BlockType.GOLD_INGOT, count: 1 },
    ingredients: [{ id: BlockType.GOLD_ORE, count: 1 }, { id: BlockType.COAL_ORE, count: 1 }],
    requiresStation: BlockType.FURNACE,
    category: 'Misc'
  },
  {
    result: { id: BlockType.PLATINUM_INGOT, count: 1 },
    ingredients: [{ id: BlockType.PLATINUM_ORE, count: 1 }, { id: BlockType.COAL_ORE, count: 2 }],
    requiresStation: BlockType.FURNACE,
    category: 'Misc'
  },
  {
    result: { id: BlockType.GLASS, count: 1 },
    ingredients: [{ id: BlockType.SAND, count: 1 }, { id: BlockType.COAL_ORE, count: 1 }],
    requiresStation: BlockType.FURNACE,
    category: 'Misc'
  }
];

export const BLOCK_NAMES: Record<number, string> = Object.keys(ITEM_DEFINITIONS).reduce((acc, key) => {
  const k = parseInt(key);
  acc[k] = ITEM_DEFINITIONS[k].name || 'Unknown';
  return acc;
}, {} as Record<number, string>);

export const isSolid = (block: number): boolean => {
  // Trees are NOT solid (player can walk through them)
  if (block === BlockType.OAK_LOG || block === BlockType.PINE_LOG || block === BlockType.BEECH_LOG || block === BlockType.JUNGLE_LOG) {
    return false;
  }
  
  // Non-solid blocks
  if (block === BlockType.AIR || block === BlockType.TORCH || block === BlockType.WATER || 
      block === BlockType.VINE || block === BlockType.MUSHROOM || block === BlockType.GLOW_TULIP || 
      block === BlockType.CANDLE || block === BlockType.WORKBENCH || block === BlockType.TABLE || 
      block === BlockType.CHAIR || block === BlockType.CHEST || block === BlockType.STALACTITE || 
      block === BlockType.STALAGMITE || block === BlockType.DOOR_OPEN || block === BlockType.SAPLING || 
      block === BlockType.ALCHEMY_TABLE || block === BlockType.ANVIL || block === BlockType.FURNACE || 
      block === BlockType.ENCHANTING_TABLE || block === BlockType.PORTAL) {
    return false;
  }
  
  // All other blocks are solid (including HELLSTONE, even if > 100)
  return true;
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
    wolf: { hp: 80, damage: 12, speed: 1.5 },
    spider: { hp: 40, damage: 6, speed: 2.0 },
    skeleton: { hp: 100, damage: 10, speed: 1.0 },
    zombie: { hp: 150, damage: 8, speed: 0.6 },
    creeper: { hp: 30, damage: 25, speed: 0.8 },
    slime: { hp: 20, damage: 5, speed: 1.2 },
    enderman: { hp: 80, damage: 15, speed: 1.5 },
    ghast: { hp: 50, damage: 10, speed: 0.6 },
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
    'wolf': [
        { itemId: BlockType.LEATHER, chance: 0.7, min: 1, max: 3 },
        { itemId: BlockType.BONE, chance: 0.5, min: 1, max: 2 }
    ],
    'spider': [
        { itemId: BlockType.SILK, chance: 0.9, min: 1, max: 3 },
        { itemId: BlockType.BONE, chance: 0.3, min: 1, max: 1 }
    ],
    'skeleton': [
        { itemId: BlockType.BONE, chance: 1.0, min: 2, max: 5 },
        { itemId: BlockType.IRON_ORE, chance: 0.2, min: 1, max: 2 }
    ],
    'zombie': [
        { itemId: BlockType.LEATHER, chance: 0.6, min: 1, max: 2 },
        { itemId: BlockType.IRON_ORE, chance: 0.3, min: 1, max: 2 }
    ],
    'creeper': [
        { itemId: BlockType.COAL_ORE, chance: 0.5, min: 1, max: 3 },
        { itemId: BlockType.GUNPOWDER, chance: 0.8, min: 1, max: 2 }
    ],
    'slime': [
        { itemId: BlockType.SLIME, chance: 1.0, min: 1, max: 3 }
    ],
    'enderman': [
        { itemId: BlockType.ENDER_PEARL, chance: 0.5, min: 1, max: 1 },
        { itemId: BlockType.OBSIDIAN, chance: 0.2, min: 1, max: 1 }
    ],
    'ghast': [
        { itemId: BlockType.GHAST_TEAR, chance: 0.6, min: 1, max: 2 },
        { itemId: BlockType.GUNPOWDER, chance: 0.4, min: 1, max: 1 }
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

// Smelting Recipes
export const SMELTING_RECIPES: SmeltingRecipe[] = [
    // Ores to Ingots
    { input: BlockType.IRON_ORE, output: BlockType.IRON_INGOT, outputCount: 1, fuelCost: 1, smeltTime: 200 },
    { input: BlockType.GOLD_ORE, output: BlockType.GOLD_INGOT, outputCount: 1, fuelCost: 1, smeltTime: 200 },
    { input: BlockType.PLATINUM_ORE, output: BlockType.PLATINUM_INGOT, outputCount: 1, fuelCost: 2, smeltTime: 300 },
    { input: BlockType.DIAMOND_ORE, output: BlockType.DIAMOND, outputCount: 1, fuelCost: 2, smeltTime: 400 },
    
    // Other materials
    { input: BlockType.SAND, output: BlockType.GLASS, outputCount: 1, fuelCost: 1, smeltTime: 150 },
    { input: BlockType.OAK_LOG, output: BlockType.CHARCOAL, outputCount: 1, fuelCost: 0, smeltTime: 100 }, // Logs smelt themselves
    { input: BlockType.PINE_LOG, output: BlockType.CHARCOAL, outputCount: 1, fuelCost: 0, smeltTime: 100 },
    { input: BlockType.BEECH_LOG, output: BlockType.CHARCOAL, outputCount: 1, fuelCost: 0, smeltTime: 100 },
];

// Fuel values (how many smelts per fuel item)
export const FUEL_VALUES: Record<number, number> = {
    [BlockType.COAL_ORE]: 8,
    [BlockType.CHARCOAL]: 8,
};
