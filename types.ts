

export enum BlockType {
  AIR = 0,
  DIRT = 1,
  GRASS = 2,
  STONE = 3,
  // Woods
  OAK_LOG = 4,
  PINE_LOG = 41,
  BEECH_LOG = 42,
  // Leaves
  OAK_LEAVES = 5,
  PINE_LEAVES = 51,
  BEECH_LEAVES = 52,
  
  SAND = 6,
  COAL_ORE = 7,
  IRON_ORE = 8,
  GOLD_ORE = 9,
  BEDROCK = 99,
  PLANKS = 10,
  BRICK = 11,
  TORCH = 12,
  SAPLING = 13,
  
  // Furniture / Assets
  WORKBENCH = 20,
  TABLE = 21,
  CHAIR = 22,
  CHEST = 23,
  CANDLE = 24,
  DOOR_CLOSED = 25,
  DOOR_OPEN = 26,

  // Biome / Flora
  WATER = 30,
  VINE = 31,
  MUSHROOM = 32,
  GLOW_TULIP = 33,
  STALACTITE = 34,
  STALAGMITE = 35,

  // Tools & Armor (Not placed in world, but Item IDs)
  WOOD_PICKAXE = 100,
  WOOD_AXE = 101,
  WOOD_SWORD = 102,
  STONE_PICKAXE = 103,
  STONE_AXE = 104,
  STONE_SWORD = 105,
  IRON_PICKAXE = 106,
  IRON_AXE = 107,
  IRON_SWORD = 108,
  BOW = 109,
  WOOD_HELMET = 200,
  WOOD_CHEST = 201,
  WOOD_LEGS = 202,
  IRON_HELMET = 203,
  IRON_CHEST = 204,
  IRON_LEGS = 205,

  // Deep Earth
  MITHRIL_ORE = 300,
  ADAMANTITE_ORE = 301,
  CRYSTAL = 302,
  FOSSIL = 303,
  ALCHEMY_TABLE = 304,

  // Potions / Ingredients
  POTION_HEALTH = 400,
  POTION_SPEED = 401,
  POTION_LIGHT = 402,
  CHITIN = 403,
  SLIME = 404,
  MAGMA_SHELL = 405,
  LEATHER = 406
}

export enum BiomeType {
  FOREST = 'Forest',
  DESERT = 'Desert',
  UNDERGROUND = 'Underground',
  HELL = 'Hell',
  SKY = 'Sky'
}

export enum ItemType {
  BLOCK = 'block',
  TOOL = 'tool',
  WEAPON = 'weapon',
  ARMOR = 'armor',
  MATERIAL = 'material',
  FURNITURE = 'furniture',
  CONSUMABLE = 'consumable'
}

export interface Item {
  id: BlockType | number;
  name: string;
  count: number;
  type: ItemType;
  placeable?: BlockType; // If it can be placed as a block
  damage?: number; // For weapons/tools
  defense?: number; // For armor
  toolPower?: number; // Mining power
  toolType?: 'pickaxe' | 'axe' | 'sword' | 'none';
  armorSlot?: 'head' | 'body' | 'legs';
  description?: string;
  emission?: number; // Light emission level (0-15)
  healAmount?: number;
  effectDuration?: number;
}

export interface Equipment {
  head: Item | null;
  body: Item | null;
  legs: Item | null;
}

export interface PlayerSkills {
  // Gathering
  miningSpeed: number; 
  miningLuck: number; 
  
  // Combat
  strength: number;
  defense: number;
  
  // Magic / Utility
  agility: number;
  alchemy: number;
  brewing: number;
}

export interface Quest {
  id: string;
  title: string;
  description: string;
  type: 'gather' | 'craft' | 'build' | 'kill';
  targetId: number | string; // BlockType ID or 'mob'
  targetCount: number;
  rewardShards: number;
}

export interface Player {
  x: number; // World coordinates (pixels)
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  isGrounded: boolean;
  facingRight: boolean;
  inventory: Item[];
  equipment: Equipment;
  selectedSlot: number;
  health: number;
  maxHealth: number;
  // XP System
  level: number;
  xp: number;
  xpToNextLevel: number;
  wisdomShards: number;
  skills: PlayerSkills;
  // Quest System
  questProgress: Record<string, number>;
  completedQuestIds: string[];
  // Computed stats
  defense: number;
  attack: number;
  // Visuals
  walkCycle: number; // 0 to 2PI
  armAngle: number;
}

export interface Mob {
  x: number;
  y: number;
  vx: number;
  vy: number;
  type: 'firefly' | 'bat' | 'crab' | 'snail' | 'beetle' | 'rabbit';
  life: number;
}

export interface World {
  width: number;
  height: number;
  tileSize: number;
  layers: number[][]; // Foreground (Physics/Mining)
  wallLayer: number[][]; // Background Walls (Visual depth)
  mobs: Mob[];
  time: number; // 0 to 1440 (minutes in a day)
}

export interface Camera {
  x: number;
  y: number;
}

export interface Recipe {
  result: { id: BlockType | number; count: number };
  ingredients: { id: BlockType | number; count: number }[];
  requiresStation?: BlockType; 
  category?: 'Tools' | 'Building' | 'Armor' | 'Furniture' | 'Misc' | 'Alchemy';
}

export interface AppSettings {
  showMiniMap: boolean;
  musicVolume: number;
  sfxVolume: number;
  particlesEnabled: boolean;
}

export type LightMap = number[][]; 

export interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    color: string;
}

export interface Cloud {
    x: number;
    y: number;
    width: number;
    speed: number;
    opacity: number;
    puffs: {x: number, y: number, r: number}[];
}

export interface Star {
    x: number; // 0-1 relative screen position
    y: number; // 0-1 relative screen position
    size: number;
    twinkleOffset: number;
}

export interface FloatingText {
    x: number;
    y: number;
    text: string;
    life: number;
    color: string;
}
