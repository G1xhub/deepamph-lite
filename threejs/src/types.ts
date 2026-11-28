// DeepAmph Three.js Edition — core types.
// Block IDs are kept identical to the original Canvas-2D version for familiarity.

export const enum B {
  AIR = 0,
  DIRT = 1,
  GRASS = 2,
  STONE = 3,
  OAK_LOG = 4,
  OAK_LEAVES = 5,
  SAND = 6,
  COAL_ORE = 7,
  IRON_ORE = 8,
  GOLD_ORE = 9,
  PINE_LOG = 41,
  PINE_LEAVES = 51,
  BEECH_LOG = 42,
  BEECH_LEAVES = 52,
  BEDROCK = 99,
  PLANKS = 10,
  BRICK = 11,
  TORCH = 12,
  SAPLING = 13,

  WORKBENCH = 20,
  TABLE = 21,
  CHAIR = 22,
  CHEST = 23,
  CANDLE = 24,
  DOOR_CLOSED = 25,
  DOOR_OPEN = 26,
  BED = 27,

  WATER = 30,
  VINE = 31,
  MUSHROOM = 32,
  GLOW_TULIP = 33,
  STALACTITE = 34,
  STALAGMITE = 35,

  WOOD_PICKAXE = 100,
  WOOD_AXE = 101,
  WOOD_SWORD = 102,
  STONE_PICKAXE = 103,
  STONE_AXE = 104,
  STONE_SWORD = 105,
  IRON_PICKAXE = 106,
  IRON_AXE = 107,
  IRON_SWORD = 108,

  WOOD_HELMET = 200,
  WOOD_CHEST = 201,
  WOOD_LEGS = 202,
  IRON_HELMET = 203,
  IRON_CHEST = 204,
  IRON_LEGS = 205,

  MITHRIL_ORE = 300,
  ADAMANTITE_ORE = 301,
  CRYSTAL = 302,
  FOSSIL = 303,
  ALCHEMY_TABLE = 304,

  POTION_HEALTH = 400,
  POTION_SPEED = 401,
  POTION_LIGHT = 402,
  CHITIN = 403,
  SLIME = 404,
  MAGMA_SHELL = 405,
  LEATHER = 406,
  CHARCOAL = 407,

  DIAMOND_ORE = 500,
  PLATINUM_ORE = 501,
  OBSIDIAN = 502,
  GLASS = 503,
  ICE = 504,
  BONE = 508,
  IRON_INGOT = 509,
  GOLD_INGOT = 510,
  PLATINUM_INGOT = 511,
  DIAMOND = 512,

  ANVIL = 600,
  FURNACE = 601,

  CACTUS = 614,
  SNOW_BLOCK = 616,
  CORAL = 617,
  HELLSTONE = 619,
  SOUL_SAND = 620,
  LAVA = 621,
  JUNGLE_LOG = 622,
  JUNGLE_LEAVES = 623,
  BAMBOO = 624,
  GUNPOWDER = 625,
  LAPIS_LAZULI = 628,

  DUNGEON_BRICK = 629,
  DUNGEON_CHEST = 631,
  DUNGEON_SPAWNER = 632,

  DIAMOND_PICKAXE = 700,
  DIAMOND_AXE = 701,
  PLATINUM_SWORD = 702,

  LEATHER_HELMET = 641,
  LEATHER_CHEST = 642,
  LEATHER_LEGS = 643,

  DIAMOND_HELMET = 800,
  DIAMOND_CHEST = 801,
  DIAMOND_LEGS = 802,
  PLATINUM_HELMET = 803,
  PLATINUM_CHEST = 804,
  PLATINUM_LEGS = 805,

  FISHING_ROD = 110,
  HOE = 637,

  // Farming & fishing
  FARMLAND = 603,
  WHEAT_SEEDS = 604,
  WHEAT = 605,
  CARROT_SEEDS = 606,
  CARROT = 607,
  POTATO_SEEDS = 608,
  POTATO = 609,
  FISH = 610,
  SALMON = 611,
  TUNA = 612,
  CLOWNFISH = 613,
}

export type ItemType = 'block' | 'tool' | 'weapon' | 'armor' | 'material' | 'furniture' | 'consumable';
export type ToolType = 'pickaxe' | 'axe' | 'sword' | 'hoe' | 'rod' | 'none';
export type ArmorSlot = 'head' | 'body' | 'legs';

export interface ItemDef {
  name: string;
  type: ItemType;
  placeable?: number;      // block id placed in the world
  damage?: number;
  defense?: number;
  toolPower?: number;
  toolType?: ToolType;
  armorSlot?: ArmorSlot;
  emission?: number;       // 0..15 like the original
  healAmount?: number;
  speedBoost?: number;     // seconds of speed potion effect
  lightBoost?: number;     // seconds of light potion effect
  desc?: string;
}

export interface ItemStack {
  id: number;
  count: number;
}

export interface Equipment {
  head: ItemStack | null;
  body: ItemStack | null;
  legs: ItemStack | null;
}

export type MobType =
  | 'firefly' | 'rabbit' | 'wolf' | 'bat' | 'snail' | 'crab'
  | 'beetle' | 'spider' | 'skeleton' | 'zombie' | 'slime'
  | 'wisp' | 'gargoyle' | 'frostwolf';

export interface Mob {
  id: number;                 // stable id for network targeting & prediction
  x: number; y: number;       // tile units, top-left of hitbox
  vx: number; vy: number;
  w: number; h: number;
  type: MobType;
  hp: number;
  facing: boolean;            // true = right
  hurtTimer: number;
  attackCd: number;
  fuse: number;                // reserved (creeper-like behavior)
  elite?: number;              // depth hp multiplier (1 = normal); drives elite visuals
}

export interface PlayerState {
  x: number; y: number;       // tile units, top-left of 1.5 x 3 hitbox
  vx: number; vy: number;
  grounded: boolean;
  facing: boolean;
  health: number;
  maxHealth: number;
  level: number;
  xp: number;
  xpToNextLevel: number;
  shards: number;
  inventory: (ItemStack | null)[];
  equipment: Equipment;
  selectedSlot: number;
  skills: Skills;
  invulnTimer: number;        // ms of invulnerability after a hit
  regenTimer: number;         // ms since last damage
  speedEffect: number;        // ms remaining
  lightEffect: number;        // ms remaining
  mana: number;
  maxMana: number;
  spellIndex: number;
  spellCooldown: number;      // ms remaining
  spawnX: number;
  spawnY: number;
}

export interface Skills {
  miningSpeed: number;
  miningLuck: number;
  strength: number;
  defense: number;
  agility: number;
}

export interface FurnaceState {
  input: ItemStack | null;
  fuel: ItemStack | null;
  output: ItemStack | null;
  progress: number;           // 0..1
  fuelRemaining: number;      // smelts remaining in current fuel item
  smeltTicks: number;
}

export interface Particle {
  x: number; y: number;
  vx: number; vy: number;
  life: number;
  r: number; g: number; b: number;
  size: number;
}

export interface WorldData {
  w: number;
  h: number;
  tiles: Uint16Array;
  walls: Uint16Array;
  time: number;               // 0..1440
  seed: number;
}

// ---------------- content: bosses, npcs, quests, farming ----------------
export type BossType = 'cave_guardian' | 'forest_king' | 'nether_titan';

export interface Boss {
  id: number;                 // stable id for network targeting & prediction
  x: number; y: number;       // tile units, top-left of the hitbox (size per BOSS_STATS)
  vx: number; vy: number;
  type: BossType;
  life: number;
  maxLife: number;
  cooldown: number;
  phase: number;              // 0 / 1 (<50%) / 2 (<25%)
  hurtTimer: number;
  touchCd: number;
}

export type NpcType = 'merchant' | 'blacksmith' | 'alchemist';

export interface Npc {
  x: number; y: number;       // tile units (1.2 x 2.8 visual)
  type: NpcType;
  name: string;
  facing: boolean;
  idleTimer: number;
}

export interface Crop {
  x: number; y: number;       // the air tile above the farmland
  type: number;               // B.WHEAT | B.CARROT | B.POTATO
  stage: number;              // 0..3
  timer: number;
}

export interface QuestDef {
  id: string;
  title: string;
  desc: string;
  type: 'gather' | 'craft' | 'build' | 'kill' | 'boss';
  targetId?: number | string;
  count: number;
  shards: number;
  items?: { id: number; count: number }[];
}

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  type: 'gather' | 'craft' | 'build' | 'kill' | 'boss' | 'level' | 'biome' | 'item';
  targetId?: number;
  count: number;
  shards: number;
  items?: { id: number; count: number }[];
}

export interface GameStats {
  gathered: Record<number, number>;
  crafted: number;
  built: number;
  kills: number;
  bossesKilled: number;
  biomes: string[];
}
