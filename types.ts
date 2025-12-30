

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
  FISHING_ROD = 110,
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
  LEATHER = 406,
  CHARCOAL = 407,

  // New Ores & Materials
  DIAMOND_ORE = 500,
  PLATINUM_ORE = 501,
  OBSIDIAN = 502,
  GLASS = 503,
  ICE = 504,
  SNOW = 505,
  SILK = 506,
  FEATHER = 507,
  BONE = 508,
  IRON_INGOT = 509,
  GOLD_INGOT = 510,
  PLATINUM_INGOT = 511,
  DIAMOND = 512,

  // New Furniture
  ANVIL = 600,
  FURNACE = 601,
  ENCHANTING_TABLE = 602,
  
  // Farming
  FARMLAND = 603,
  WHEAT_SEEDS = 604,
  WHEAT = 605,
  CARROT_SEEDS = 606,
  CARROT = 607,
  POTATO_SEEDS = 608,
  POTATO = 609,
  
  // Fishing
  FISH = 610,
  SALMON = 611,
  TUNA = 612,
  CLOWNFISH = 613,
  
  // New Biome Blocks
  CACTUS = 614,
  SNOW_BLOCK = 616,
  CORAL = 617,
  SEAWEED = 618,
  HELLSTONE = 619, // Renamed from NETHERRACK (Minecraft name)
  SOUL_SAND = 620,
  LAVA = 621,
  JUNGLE_LOG = 622,
  JUNGLE_LEAVES = 623,
  BAMBOO = 624,
  
  // New Mob Drops
  GUNPOWDER = 625,
  ENDER_PEARL = 626,
  GHAST_TEAR = 627,
  
  // Enchanting Materials
  LAPIS_LAZULI = 628,
  
  // Dungeon Blocks
  DUNGEON_BRICK = 629,
  DUNGEON_DOOR = 630,
  DUNGEON_CHEST = 631,
  DUNGEON_SPAWNER = 632,
  
  // Portal Blocks
  PORTAL_FRAME = 633,
  PORTAL = 634,
  ENDER_PORTAL_FRAME = 635,
  
  // New Tools & Items
  SHOVEL = 636,
  HOE = 637,
  CHAINMAIL_HELMET = 638,
  CHAINMAIL_CHEST = 639,
  CHAINMAIL_LEGS = 640,
  LEATHER_HELMET = 641,
  LEATHER_CHEST = 642,
  LEATHER_LEGS = 643,
  NETHERITE_HELMET = 644,
  NETHERITE_CHEST = 645,
  NETHERITE_LEGS = 646,
  NETHERITE_SWORD = 647,
  NETHERITE_PICKAXE = 648,
  NETHERITE_AXE = 649,
  
  // Food Items
  BREAD = 650,
  COOKED_FISH = 651,
  COOKED_SALMON = 652,
  APPLE = 653,
  GOLDEN_APPLE = 654,
  
  // Potions & Scrolls
  POTION_STRENGTH = 655,
  POTION_INVISIBILITY = 656,
  SCROLL_TELEPORT = 657,
  SCROLL_FIREBALL = 658,
  
  // New Crafting Stations
  BREWING_STAND = 659,
  SMITHING_TABLE = 660,
  LOOM = 661,
  CARTOGRAPHY_TABLE = 662,
  
  // Materials for Crafting Stations
  BLAZE_ROD = 663,
  STRING = 664,
  PAPER = 665,
  COBBLESTONE = 666,

  // New Tools
  DIAMOND_PICKAXE = 700,
  DIAMOND_AXE = 701,
  PLATINUM_SWORD = 702,
  OBSIDIAN_AXE = 703,

  // New Armor
  DIAMOND_HELMET = 800,
  DIAMOND_CHEST = 801,
  DIAMOND_LEGS = 802,
  PLATINUM_HELMET = 803,
  PLATINUM_CHEST = 804,
  PLATINUM_LEGS = 805
}

export enum BiomeType {
  FOREST = 'Forest',
  DESERT = 'Desert',
  UNDERGROUND = 'Underground',
  HELL = 'Hell',
  SKY = 'Sky',
  SNOW = 'Snow',
  JUNGLE = 'Jungle',
  OCEAN = 'Ocean',
  NETHER = 'Nether'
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
  enchantments?: Enchantment[]; // Applied enchantments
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
  type: 'gather' | 'craft' | 'build' | 'kill' | 'explore' | 'trade' | 'complete_dungeon' | 'reach_level';
  targetId?: number | string; // BlockType ID or 'mob' or biome name
  targetCount: number;
  rewardShards: number;
  rewardItems?: { id: number; count: number }[];
  questChain?: string; // ID of next quest in chain
  isDaily?: boolean;
  isBounty?: boolean;
  expiresAt?: number; // Timestamp for daily quests
  difficulty?: 'easy' | 'medium' | 'hard' | 'expert';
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
  // Magic System
  mana: number;
  maxMana: number;
  selectedSpell: number;
  spells: Spell[];
  // Fishing
  isFishing: boolean;
  fishingTimer: number;
  fishingProgress: number; // 0-1
  // Visuals
  walkCycle: number; // 0 to 2PI
  armAngle: number;
  // Portal teleportation
  isTeleporting?: boolean;
}

export interface Mob {
  x: number;
  y: number;
  vx: number;
  vy: number;
  type: 'firefly' | 'bat' | 'crab' | 'snail' | 'beetle' | 'rabbit' | 'wolf' | 'spider' | 'skeleton' | 'zombie';
  life: number;
}

export interface Portal {
  id: string;
  x: number; // Tile X
  y: number; // Tile Y
  linkedTo?: string; // ID of linked portal
  name?: string; // Optional name for the portal
}

export interface Achievement {
  id: string;
  name: string;
  description: string;
  icon?: string;
  category: 'mining' | 'combat' | 'crafting' | 'exploration' | 'building' | 'farming' | 'fishing' | 'general';
  requirement: {
    type: 'gather' | 'kill' | 'craft' | 'build' | 'reach_level' | 'complete_quest' | 'visit_biome' | 'defeat_boss';
    targetId?: number | string;
    count: number;
  };
  reward?: {
    wisdomShards?: number;
    itemId?: number;
    itemCount?: number;
  };
  unlocked: boolean;
  unlockedAt?: number; // Timestamp
}

export interface World {
  width: number;
  height: number;
  tileSize: number;
  layers: number[][]; // Foreground (Physics/Mining)
  wallLayer: number[][]; // Background Walls (Visual depth)
  mobs: Mob[];
  bosses: Boss[];
  npcs: NPC[];
  time: number; // 0 to 1440 (minutes in a day)
  crops: Crop[]; // Farming crops with growth state
  dungeons: Dungeon[]; // Dungeon structures
  portals: Portal[]; // Teleporter portals
}

export interface Crop {
  x: number; // Tile X
  y: number; // Tile Y
  type: BlockType; // WHEAT, CARROT, POTATO
  growthStage: number; // 0-3 (0 = seed, 3 = fully grown)
  growthTimer: number; // Time until next growth stage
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

export interface Boss {
    x: number;
    y: number;
    vx: number;
    vy: number;
    type: 'cave_guardian' | 'forest_king' | 'world_eater';
    life: number;
    maxLife: number;
    attackCooldown: number;
    attackPattern: number;
    phase: number;
}

export interface Spell {
    id: string;
    name: string;
    manaCost: number;
    cooldown: number;
    damage?: number;
    healAmount?: number;
    range?: number;
}

export interface NPC {
    x: number;
    y: number;
    vx: number;
    vy: number;
    type: 'merchant' | 'blacksmith' | 'alchemist';
    dialogue: string[];
    trades: Trade[];
    id: string; // Unique ID for this NPC
    facingRight: boolean;
    idleTimer: number;
}

export interface Trade {
    give: { id: BlockType | number; count: number };
    receive: { id: BlockType | number; count: number };
}

export interface DungeonRoom {
    x: number;
    y: number;
    width: number;
    height: number;
    type: 'normal' | 'treasure' | 'boss';
}

export interface Dungeon {
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
    roomCount: number;
    cleared: boolean;
    bossRoom: { x: number; y: number; width: number; height: number };
    rooms: DungeonRoom[];
}

export interface Enchantment {
    id: string;
    name: string;
    level: number; // I-V
    applicableTo: 'tool' | 'weapon' | 'armor' | 'all';
}

export interface EnchantingState {
    item: Item | null;
    selectedEnchantment: string | null;
    x: number; // World tile X
    y: number; // World tile Y
}

export interface SmeltingRecipe {
    input: BlockType | number;
    output: BlockType | number;
    outputCount: number;
    fuelCost: number; // Coal units needed
    smeltTime: number; // Time in game ticks
}

export interface FurnaceState {
    input: Item | null;
    fuel: Item | null;
    output: Item | null;
    progress: number; // 0-1
    fuelRemaining: number; // Remaining fuel units
    isActive: boolean;
    x: number; // World tile X
    y: number; // World tile Y
}
