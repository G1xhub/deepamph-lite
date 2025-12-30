import React, { useRef, useEffect, useCallback } from 'react';
import { World, Player, BlockType, Item, ItemType, Particle, Cloud, Star, FloatingText, AppSettings, Mob, NPC } from '../types';
import { 
  TILE_SIZE, 
  BLOCK_COLORS,
  TERMINAL_VELOCITY,
  isSolid,
  INVENTORY_SIZE,
  getItemDef,
  XP_VALUES,
  BASE_MINING_DELAY,
  PLAYER_SPEED,
  JUMP_FORCE,
  GRAVITY,
  MOB_STATS,
  LOOT_TABLES
} from '../constants';
import { generateWorld, placeTree } from '../utils/worldGen';
import { computeVisibleLightMap, LightingContext } from '../utils/lighting';
import { playSound, initAudio, startMusic } from '../utils/sound';
// Performance optimization imports
import { getCachedLighting, invalidateLightingCache } from './game/lightingCache';
import { getMapImage, invalidateMapCache } from './game/mapCache';
import { updateNPCs } from './game/entities';
import { drawNPCs } from './game/renderers/NPCRenderer';
import { isInViewport } from './game/physics';
// Graphics improvements
import { drawDetailedBlock as drawDetailedBlockRenderer, drawSpecialBlock, setCachedTime } from './game/renderers/BlockRenderer';
import { ShaderPipeline, applyAmbientOcclusion } from './game/renderers/ShaderEffects';
import { drawBackground } from './game/renderers/BackgroundRenderer';
// Performance optimizations
import { groupBlocksByType, renderBatchedBlocks, needsCustomRendering } from './game/renderers/BatchRenderer';
import { getPerformanceMonitor } from './game/performanceMonitor';
import { getSpriteAtlas } from './game/renderers/SpriteAtlas';

interface GameCanvasProps {
  onInventoryUpdate: (player: Player) => void;
  onLevelUp: () => void;
  onQuestProgress: (type: 'gather' | 'build' | 'kill', id: number | string, amount: number) => void;
  onFurnaceInteract?: (x: number, y: number) => void;
  onNPCInteract?: (npc: NPC) => void;
  onEnchantingInteract?: (x: number, y: number) => void;
  worldRef: React.MutableRefObject<World | undefined>;
  playerRef: React.MutableRefObject<Player | undefined>;
  isPaused: boolean;
  settings: AppSettings;
  showFullMap: boolean;
}

interface Confetti {
    x: number;
    y: number;
    speed: number;
    color: string;
    sway: number;
    swayOffset: number;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({ onInventoryUpdate, onLevelUp, onQuestProgress, onAchievementUnlocked, onFurnaceInteract, onNPCInteract, onEnchantingInteract, worldRef, playerRef, isPaused, settings, showFullMap }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number | undefined>(undefined);
  
  // Start zoomed out for intro effect
  const zoom = useRef<number>(0.5);
  const introAnimFinished = useRef<boolean>(false);

  const mapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastMineTime = useRef<number>(0); 
  const lastSwingTime = useRef<number>(0);
  
  // Input State
  const keys = useRef<Record<string, boolean>>({});
  const mouse = useRef({ x: 0, y: 0, leftDown: false, rightDown: false });
  const particles = useRef<Particle[]>([]);
  const floatingTexts = useRef<FloatingText[]>([]);
  const confettiRef = useRef<Confetti[]>([]);
  
  // Background State
  const clouds = useRef<Cloud[]>([]);
  const stars = useRef<Star[]>([]);

  // Position Safety
  const lastValidPos = useRef<{x: number, y: number} | null>(null);

  // Performance optimization: Frame counter for throttling
  const frameCounter = useRef<number>(0);
  
  // Shader Pipeline für Post-Processing
  const shaderPipelineRef = useRef<ShaderPipeline | null>(null);
  
  // Performance Monitor
  const performanceMonitor = getPerformanceMonitor();
  
  // Guard flag to prevent multiple world generations
  const worldGenerationStarted = useRef<boolean>(false);

  // Spawn Safety Helper
  const findSafeSpawn = (world: World) => {
      const midX = Math.floor(world.width / 2);
      // Scan from top (sky) down to find ground
      for (let y = 0; y < world.height; y++) {
          const block = world.layers[y]?.[midX];
          if (block && block !== BlockType.AIR && block !== BlockType.WATER) {
              return { x: midX * TILE_SIZE, y: (y - 3) * TILE_SIZE };
          }
      }
      return { x: midX * TILE_SIZE, y: 100 }; // Fallback
  };

  // Initialize Game State
  useEffect(() => {
    // Guard: Only generate world once (even if component remounts)
    if (worldRef.current || worldGenerationStarted.current) {
        if (worldRef.current) {
            console.log('World already exists, skipping generation');
        } else {
            console.log('World generation already started, waiting...');
        }
        
        // If world exists but player has reset flag (-1), re-calculate spawn
        if (playerRef.current && playerRef.current.x === -1) {
            const spawn = findSafeSpawn(worldRef.current);
            playerRef.current.x = spawn.x;
            playerRef.current.y = spawn.y;
            playerRef.current.vx = 0;
            playerRef.current.vy = 0;
            lastValidPos.current = { ...spawn };
            onInventoryUpdate({...playerRef.current});
        }
        return;
    }
    
    worldGenerationStarted.current = true;
    console.log('Generating world...');
    const startTime = performance.now();
    const initialWorld = generateWorld();
    const endTime = performance.now();
    worldRef.current = initialWorld;
    console.log(`World generated successfully in ${(endTime - startTime).toFixed(2)}ms`);
    
    // Initialize sprite atlas for performance
    const spriteAtlas = getSpriteAtlas();
    spriteAtlas.initialize(initialWorld);
    
    // Initial spawn calculation
    const spawn = findSafeSpawn(initialWorld);
    lastValidPos.current = { ...spawn };

    const initialInventory: Item[] = Array.from({ length: INVENTORY_SIZE }, (_, i) => {
        if (i === 0) return { ...getItemDef(BlockType.WOOD_PICKAXE), id: BlockType.WOOD_PICKAXE, count: 1 } as Item;
        if (i === 1) return { ...getItemDef(BlockType.WOOD_AXE), id: BlockType.WOOD_AXE, count: 1 } as Item;
        if (i === 2) return { ...getItemDef(BlockType.TORCH), id: BlockType.TORCH, count: 10 } as Item;
        return { id: BlockType.AIR, name: 'Empty', count: 0, type: ItemType.BLOCK };
    });

    playerRef.current = {
        x: spawn.x,
        y: spawn.y,
        vx: 0,
        vy: 0,
        width: 24,  
        height: 48, 
        isGrounded: false,
        facingRight: true,
        inventory: initialInventory,
        equipment: { head: null, body: null, legs: null },
        selectedSlot: 0,
        health: 100,
        maxHealth: 100,
        level: 1,
        xp: 0,
        xpToNextLevel: 100,
        defense: 0,
        attack: 0,
        walkCycle: 0,
        armAngle: 0,
        wisdomShards: 0,
        skills: { 
            miningLuck: 0, 
            miningSpeed: 0, 
            agility: 0, 
            defense: 0, 
            strength: 0,
            alchemy: 0,
            brewing: 0
        },
        questProgress: {},
        completedQuestIds: [],
        mana: 50,
        maxMana: 50,
        selectedSpell: 0,
        spells: [],
        isFishing: false,
        fishingTimer: 0,
        fishingProgress: 0,
        isTeleporting: false
    };
    onInventoryUpdate({...playerRef.current});

    // Init Clouds & Stars
    for (let i = 0; i < 20; i++) {
        clouds.current.push({
            x: Math.random() * window.innerWidth * 2,
            y: Math.random() * 200,
            width: 60 + Math.random() * 100,
            speed: 0.1 + Math.random() * 0.2,
            opacity: 0.4 + Math.random() * 0.4,
            puffs: []
        });
    }
    for (let i = 0; i < 150; i++) {
        stars.current.push({
            x: Math.random(),
            y: Math.random() * 0.6, 
            size: Math.random() * 2,
            twinkleOffset: Math.random() * 100
        });
    }
    
    generateMapImage(initialWorld);
  }, []);

  const generateMapImage = (world: World) => {
      const cvs = document.createElement('canvas');
      cvs.width = world.width;
      cvs.height = world.height;
      const ctx = cvs.getContext('2d');
      if (!ctx) return;
      
      const imgData = ctx.createImageData(world.width, world.height);
      const data = imgData.data;
      
      for(let y=0; y<world.height; y++) {
          for(let x=0; x<world.width; x++) {
              const idx = (y * world.width + x) * 4;
              const block = world.layers[y][x];
              const wall = world.wallLayer[y][x];
              
              let color = [0,0,0,0]; // RGBA
              
              if (block !== BlockType.AIR) {
                  const hex = BLOCK_COLORS[block] || '#ffffff';
                  const r = parseInt(hex.substring(1,3), 16);
                  const g = parseInt(hex.substring(3,5), 16);
                  const b = parseInt(hex.substring(5,7), 16);
                  color = [r, g, b, 255];
              } else if (wall !== BlockType.AIR) {
                   const hex = BLOCK_COLORS[wall] || '#ffffff';
                   const r = parseInt(hex.substring(1,3), 16);
                   const g = parseInt(hex.substring(3,5), 16);
                   const b = parseInt(hex.substring(5,7), 16);
                   color = [Math.floor(r*0.5), Math.floor(g*0.5), Math.floor(b*0.5), 255];
              }
              
              data[idx] = color[0];
              data[idx+1] = color[1];
              data[idx+2] = color[2];
              data[idx+3] = color[3];
          }
      }
      ctx.putImageData(imgData, 0, 0);
      mapCanvasRef.current = cvs;
  };

  const spawnParticles = (x: number, y: number, color: string) => {
      if (!settings.particlesEnabled) return;
      for(let i=0; i<5; i++) {
          particles.current.push({
              x: x + Math.random() * TILE_SIZE,
              y: y + Math.random() * TILE_SIZE,
              vx: (Math.random() - 0.5) * 4,
              vy: (Math.random() - 0.5) * 4,
              life: 1.0,
              color: color
          });
      }
  };

  const spawnFloatingText = (x: number, y: number, text: string, color: string = '#fff') => {
      floatingTexts.current.push({
          x, y, text, life: 1.0, color
      });
  };

  const triggerConfetti = () => {
      if (!canvasRef.current) return;
      const width = canvasRef.current.width;
      const colors = ['#f87171', '#fbbf24', '#34d399', '#60a5fa', '#a78bfa'];
      
      for(let i=0; i<150; i++) {
          confettiRef.current.push({
              x: Math.random() * width,
              y: -Math.random() * 500 - 10,
              speed: 2 + Math.random() * 5,
              color: colors[Math.floor(Math.random() * colors.length)],
              sway: Math.random() * 0.1,
              swayOffset: Math.random() * Math.PI * 2
          });
      }
  };

  const addXp = (amount: number, x: number, y: number, skipUpdate: boolean = false) => {
      if (!playerRef.current) return;
      const p = playerRef.current;
      p.xp += amount;
      spawnFloatingText(x, y, `+${amount} XP`, '#4caf50');
      
      if (p.xp >= p.xpToNextLevel) {
          p.level++;
          p.xp -= p.xpToNextLevel;
          p.xpToNextLevel = Math.floor(p.xpToNextLevel * 1.2);
          p.maxHealth += 10;
          p.health = p.maxHealth;
          p.wisdomShards = (p.wisdomShards || 0) + 3;
          triggerConfetti();
          playSound('levelup');
          onLevelUp(); 
      }
      // Always update to ensure XP bar and wisdom shards are synced
      onInventoryUpdate({...p});
  };

  // Safe Block Getter
  const safeGetBlock = (world: World, x: number, y: number): number | undefined => {
      const ix = x | 0;
      const iy = y | 0;
      if (iy < 0 || iy >= world.height || ix < 0 || ix >= world.width) return undefined;
      return world.layers[iy]?.[ix];
  };

  // Helper to find best tool in inventory based on context
  const getAutoSelectedTool = (player: Player, targetBlock: BlockType, isMob: boolean): Item | null => {
    const isWood = targetBlock === BlockType.OAK_LOG || targetBlock === BlockType.PINE_LOG || targetBlock === BlockType.BEECH_LOG || targetBlock === BlockType.PLANKS;
    const isMineable = isSolid(targetBlock) && !isWood;

    let bestTool: Item | null = null;
    let bestPower = -1;

    player.inventory.forEach(item => {
        if (item.count <= 0) return;

        let score = -1;
        
        if (isMob) {
            // Find best weapon
            if (item.type === ItemType.WEAPON || item.toolType === 'sword') {
                score = item.damage || 0;
            }
        } else if (isWood) {
             // Find best axe
             if (item.toolType === 'axe') {
                 score = item.toolPower || 0;
             }
        } else if (isMineable) {
             // Find best pickaxe
             if (item.toolType === 'pickaxe') {
                 score = item.toolPower || 0;
             }
        } else if (targetBlock === BlockType.AIR) {
             // If air and nothing targeted, maybe auto-select Torch if available?
             if (item.id === BlockType.TORCH) {
                 score = 100;
             }
        }

        if (score > bestPower) {
            bestPower = score;
            bestTool = item;
        }
    });

    return bestTool;
  };

  // Improved Flicker Algorithm
  const getFireFlicker = (time: number, seed: number) => {
      // Combines multiple sine waves at different frequencies for an organic look
      const s1 = Math.sin(time * 8 + seed);
      const s2 = Math.sin(time * 19 + seed * 2);
      const s3 = Math.sin(time * 33 + seed * 0.5);
      return 1.0 + (s1 * 0.05 + s2 * 0.03 + s3 * 0.02);
  };

  const updateNature = (world: World) => {
      // Random tick: Pick random chunks of the world to update
      // Updating the whole world is too slow. We pick 50 random spots.
      try {
          for (let i = 0; i < 50; i++) {
              const x = Math.floor(Math.random() * world.width);
              const y = Math.floor(Math.random() * world.height);
              const block = safeGetBlock(world, x, y);

              if (block === BlockType.SAPLING) {
                  // Grow Tree Chance
                  if (Math.random() > 0.98) { // Rare tick
                      // Check space
                      if (safeGetBlock(world, x, y-1) === BlockType.AIR) {
                          const type = Math.random() > 0.5 ? 'oak' : 'pine';
                          placeTree(world.layers, world.wallLayer, x, y, type);
                      }
                  }
              }
              else if (block === BlockType.GRASS) {
                  // Spontaneous Growth (Sapling or Flower)
                  // Only if Light (Daytime) and empty space
                  if (world.time > 300 && world.time < 1100 && safeGetBlock(world, x, y-1) === BlockType.AIR) {
                      if (Math.random() > 0.9995) {
                          world.layers[y-1][x] = BlockType.SAPLING;
                      }
                  }
              }
              else if (block === BlockType.STONE) {
                  // Cave Growth (Mushrooms)
                  // Needs to be dark and empty
                  if (safeGetBlock(world, x, y-1) === BlockType.AIR && y > world.height * 0.3) {
                      if (Math.random() > 0.9998) {
                          world.layers[y-1][x] = Math.random() > 0.5 ? BlockType.MUSHROOM : BlockType.GLOW_TULIP;
                      }
                  }
              }
          }
      } catch (e) {
          // ignore
      }
  };

  const addToInventory = (player: Player, blockType: BlockType | number, count: number = 1) => {
    let remaining = count;
    
    // 1. Fill existing stacks
    player.inventory.forEach(item => {
        if (remaining <= 0) return;
        if (item.id === blockType && item.count < 99) {
            const space = 99 - item.count;
            const add = Math.min(space, remaining);
            item.count += add;
            remaining -= add;
        }
    });

    // 2. Fill empty slots
    if (remaining > 0) {
        const emptyIndices = player.inventory
            .map((item, idx) => ({ item, idx }))
            .filter(({ item }) => item.count === 0 || item.id === BlockType.AIR)
            .map(({ idx }) => idx);
            
        for (const idx of emptyIndices) {
            if (remaining <= 0) break;
            const def = getItemDef(blockType);
            const add = Math.min(99, remaining);
            player.inventory[idx] = { ...def, id: blockType, count: add, type: def.type || ItemType.MATERIAL } as Item;
            remaining -= add;
        }
    }
  };

  const handleLootDrop = (lootKey: string | number, x: number, y: number) => {
      const table = LOOT_TABLES[lootKey];
      if (!table) return;

      if (!playerRef.current) return;
      const player = playerRef.current;

      let droppedSomething = false;

      table.forEach(entry => {
          if (Math.random() < entry.chance) {
              const amount = Math.floor(entry.min + Math.random() * (entry.max - entry.min + 1));
              if (amount > 0) {
                  addToInventory(player, entry.itemId, amount);
                  const def = getItemDef(entry.itemId);
                  spawnFloatingText(x, y, `+${amount} ${def.name}`, '#ffff00');
                  droppedSomething = true;
              }
          }
      });
  };

  const update = useCallback(() => {
    try {
        const player = playerRef.current;
        const world = worldRef.current;
        const canvas = canvasRef.current;

        // Intro Zoom Effect
        if (!introAnimFinished.current) {
            zoom.current += (1.0 - zoom.current) * 0.02; // Smooth Lerp
            if (Math.abs(1.0 - zoom.current) < 0.005) {
                zoom.current = 1.0;
                introAnimFinished.current = true;
            }
        }
        
        // Zoom Sanity Check (prevents transform matrix crash)
        if (!Number.isFinite(zoom.current) || zoom.current <= 0) zoom.current = 1.0;

        // SANITIZATION: Player
        if (player) {
            if (!Number.isFinite(player.x) || !Number.isFinite(player.y)) {
                // Restore from safe spot
                if (lastValidPos.current) {
                    player.x = lastValidPos.current.x;
                    player.y = lastValidPos.current.y;
                    player.vx = 0;
                    player.vy = 0;
                } else {
                    // Critical fallback
                    player.x = 0;
                    player.y = 0;
                }
            } else {
                // Position is good, update safe spot
                if (world) {
                    // Update valid pos roughly every 60 frames or so to not be too jumpy? 
                    // Or just always if grounded.
                    if (player.isGrounded) {
                        lastValidPos.current = { x: player.x, y: player.y };
                    } else if (!lastValidPos.current) {
                        lastValidPos.current = { x: player.x, y: player.y };
                    }
                }
            }
            
            if (!Number.isFinite(player.vx)) player.vx = 0;
            if (!Number.isFinite(player.vy)) player.vy = 0;
        }

        if (!player || !world || !canvas || !world.layers) return;
        if (isPaused) return;

        const tileX = Math.floor((player.x + player.width/2) / TILE_SIZE);
        const tileY = Math.floor((player.y + player.height/2) / TILE_SIZE);
        const inWater = safeGetBlock(world, tileX, tileY) === BlockType.WATER;

        let speed = PLAYER_SPEED * (1 + (player.skills?.agility || 0) * 0.1);
        if (inWater) speed *= 0.5;

        // --- PHYSICS ---
        if (keys.current['a'] || keys.current['arrowleft']) {
            player.vx = -speed;
            player.facingRight = false;
            player.walkCycle += 0.25;
            if (Math.random() > 0.9 && player.isGrounded) playSound('step');
        } else if (keys.current['d'] || keys.current['arrowright']) {
            player.vx = speed;
            player.facingRight = true;
            player.walkCycle += 0.25;
            if (Math.random() > 0.9 && player.isGrounded) playSound('step');
        } else {
            player.vx *= inWater ? 0.9 : 0.8;
            if (Math.abs(player.vx) < 0.1) player.vx = 0;
            player.walkCycle = 0;
        }

        if ((keys.current['w'] || keys.current['arrowup'] || keys.current[' '])) {
            if (inWater) {
                player.vy = -2; // Swim up
            } else if (player.isGrounded) {
                player.vy = JUMP_FORCE;
                player.isGrounded = false;
                playSound('jump');
            }
        }

        if (inWater) {
            player.vy += 0.1;
            if (player.vy > 2) player.vy = 2;
        } else {
            player.vy += GRAVITY;
            if (player.vy > TERMINAL_VELOCITY) player.vy = TERMINAL_VELOCITY;
        }

        // Strict World Boundary Check
        if (player.x + player.vx < 0 || player.x + player.vx > (world.width * TILE_SIZE) - player.width) {
            player.vx = 0;
        }

        player.x += player.vx;
        checkCollision(player, world, 'x');
        player.y += player.vy;
        player.isGrounded = false;
        checkCollision(player, world, 'y');

        // VOID RESPAWN SAFETY
        // If falling forever (bug or glitch), put them back on surface
        if (player.y > world.height * TILE_SIZE + 200) { 
            const spawn = findSafeSpawn(world);
            player.x = spawn.x;
            player.y = spawn.y;
            player.vy = 0;
            lastValidPos.current = { ...spawn };
        }
        
        // Horizontal Clamp
        if (player.x < 0) player.x = 0;
        if (player.x > world.width * TILE_SIZE - player.width) player.x = world.width * TILE_SIZE - player.width;

        // --- INTERACTION ---
        const effectiveWidth = canvas.width / zoom.current;
        const effectiveHeight = canvas.height / zoom.current;
        if (effectiveWidth === 0 || effectiveHeight === 0 || !isFinite(effectiveWidth)) return;

        // Clamp Camera
        let cameraX = Math.floor(player.x - effectiveWidth / 2);
        let cameraY = Math.floor(player.y - effectiveHeight / 2);
        
        // Prevent showing void
        const maxCamX = (world.width * TILE_SIZE) - effectiveWidth;
        const maxCamY = (world.height * TILE_SIZE) - effectiveHeight;
        
        // Strict clamp
        if (cameraX < 0) cameraX = 0;
        if (cameraY < 0) cameraY = 0;
        
        const rect = canvas.getBoundingClientRect();
        
        const mouseScreenX = mouse.current.x - rect.left;
        const mouseScreenY = mouse.current.y - rect.top;
        
        // Check if mouse interaction coordinates are valid
        if (isFinite(mouseScreenX) && isFinite(mouseScreenY)) {
            const mouseWorldX = (mouseScreenX / zoom.current) + cameraX;
            const mouseWorldY = (mouseScreenY / zoom.current) + cameraY;
            
            if (isFinite(mouseWorldX) && isFinite(mouseWorldY)) {
                const dx = mouseWorldX - (player.x + player.width/2);
                const dy = mouseWorldY - (player.y + player.height/2);
                player.armAngle = Math.atan2(dy, dx);

                const mTileX = Math.floor(mouseWorldX / TILE_SIZE);
                const mTileY = Math.floor(mouseWorldY / TILE_SIZE);
                const dist = Math.sqrt(dx*dx + dy*dy);
                const range = 8 * TILE_SIZE; 

                // Auto-Select Logic
                let activeTool = player.inventory[player.selectedSlot];
                const isShiftHeld = keys.current['shift'];

                // MOUSE LOGIC SAFETY
                if (mTileY >= 0 && mTileY < world.height && mTileX >= 0 && mTileX < world.width) {
                    const targetBlock = safeGetBlock(world, mTileX, mTileY) || BlockType.AIR;
                    const hoveredMob = world.mobs.find(m => 
                        Math.abs(m.x - mouseWorldX) < 16 && Math.abs(m.y - mouseWorldY) < 16
                    );

                    if (isShiftHeld) {
                        const autoTool = getAutoSelectedTool(player, targetBlock, !!hoveredMob);
                        if (autoTool) activeTool = autoTool;
                    }

                    if (dist < range) {
                        // Fishing Logic
                        if (activeTool && activeTool.id === BlockType.FISHING_ROD && targetBlock === BlockType.WATER) {
                            if (!player.isFishing) {
                                // Start fishing
                                player.isFishing = true;
                                player.fishingTimer = 0;
                                player.fishingProgress = 0;
                            }
                        }
                        
                        if (mouse.current.leftDown) {
                            // Stop fishing if moving
                            if (player.isFishing) {
                                player.isFishing = false;
                                player.fishingTimer = 0;
                                player.fishingProgress = 0;
                            }
                            
                            // Boss Combat
                            const hoveredBoss = world.bosses.find(b => 
                                Math.abs(b.x - mouseWorldX) < 24 && Math.abs(b.y - mouseWorldY) < 24
                            );
                            
                            if (hoveredBoss) {
                                if (Date.now() - lastMineTime.current > 400) {
                                    const damage = (activeTool?.damage || 1) + (player.attack || 0);
                                    hoveredBoss.life -= damage;
                                    
                                    spawnFloatingText(hoveredBoss.x, hoveredBoss.y, `-${damage}`, '#ff0000');
                                    spawnParticles(hoveredBoss.x, hoveredBoss.y, '#ff0000');
                                    
                                    if (hoveredBoss.life <= 0) {
                                        world.bosses = world.bosses.filter(b => b !== hoveredBoss);
                                        addXp(500, hoveredBoss.x, hoveredBoss.y);
                                        // Boss Loot
                                        if (hoveredBoss.type === 'cave_guardian') {
                                            addToInventory(player, BlockType.DIAMOND, 5);
                                            addToInventory(player, BlockType.PLATINUM_INGOT, 3);
                                        } else if (hoveredBoss.type === 'forest_king') {
                                            addToInventory(player, BlockType.DIAMOND, 3);
                                            addToInventory(player, BlockType.PLATINUM_INGOT, 5);
                                        }
                                    }
                                    
                                    lastMineTime.current = Date.now();
                                    lastSwingTime.current = Date.now();
                                    playSound('build');
                                }
                            }
                            // Combat
                            else if (hoveredMob) {
                                if (Date.now() - lastMineTime.current > 400) {
                                    // Mob Hit Logic
                                    const damage = (activeTool?.damage || 1) + (player.attack || 0);
                                    hoveredMob.life -= damage;
                                    
                                    // Knockback
                                    const knockDir = hoveredMob.x > player.x ? 1 : -1;
                                    hoveredMob.vx = knockDir * 5;
                                    hoveredMob.vy = -3;

                                    spawnFloatingText(hoveredMob.x, hoveredMob.y, `-${damage}`, '#ff0000');
                                    spawnParticles(hoveredMob.x, hoveredMob.y, '#ff0000');
                                    
                                    if (hoveredMob.life <= 0) {
                                        // Mob Death
                                        world.mobs = world.mobs.filter(m => m !== hoveredMob);
                                        addXp(20, hoveredMob.x, hoveredMob.y);
                                        onQuestProgress('kill', hoveredMob.type, 1);
                                        
                                        // Loot Drop
                                        handleLootDrop(hoveredMob.type, hoveredMob.x, hoveredMob.y);
                                    }

                                    lastMineTime.current = Date.now();
                                    lastSwingTime.current = Date.now();
                                    playSound('build'); // Temp hit sound
                                }
                            } 
                            // Mining
                            else {
                                const currentTool = activeTool;
                                const toolPower = currentTool?.toolPower || 0;
                                const skillLevel = player.skills?.miningSpeed || 0;
                                
                                const delay = Math.max(100, BASE_MINING_DELAY - (skillLevel * 50) - (toolPower * 2));
                                
                                if (Date.now() - lastMineTime.current > delay) {
                                    const block = safeGetBlock(world, mTileX, mTileY);
                                    if (block && block !== BlockType.AIR && block !== BlockType.BEDROCK && block !== BlockType.WATER) {
                                        // Explicitly modify layer via array access since safeGetBlock returns value
                                        if (world.layers[mTileY]) {
                                            world.layers[mTileY][mTileX] = BlockType.AIR;
                                            lastMineTime.current = Date.now();
                                            lastSwingTime.current = Date.now();

                                            // Invalidate caches when world changes (chunk-based)
                                            invalidateLightingCache(mTileX * TILE_SIZE, mTileY * TILE_SIZE);
                                            invalidateMapCache();

                                            const doubleDrop = Math.random() < (player.skills?.miningLuck || 0) * 0.1;
                                            
                                            // Chest Loot Logic
                                            if (block === BlockType.CHEST || block === BlockType.DUNGEON_CHEST) {
                                                // Dungeon chests have better loot
                                                if (block === BlockType.DUNGEON_CHEST) {
                                                    // Better loot table for dungeon chests
                                                    const lootItems = [
                                                        { id: BlockType.DIAMOND, count: 2 + Math.floor(Math.random() * 3) },
                                                        { id: BlockType.PLATINUM_INGOT, count: 3 + Math.floor(Math.random() * 5) },
                                                        { id: BlockType.GOLD_INGOT, count: 5 + Math.floor(Math.random() * 10) },
                                                        { id: BlockType.LAPIS_LAZULI, count: 5 + Math.floor(Math.random() * 10) },
                                                    ];
                                                    lootItems.forEach(item => {
                                                        if (Math.random() > 0.3) { // 70% chance for each item
                                                            addToInventory(player, item.id, item.count);
                                                        }
                                                    });
                                                } else {
                                                    handleLootDrop(BlockType.CHEST, mTileX * TILE_SIZE, mTileY * TILE_SIZE);
                                                }
                                                addToInventory(player, BlockType.CHEST, 1); // Also get the chest item
                                            } else {
                                                // Standard Block Drop
                                                addToInventory(player, block, 1 + (doubleDrop ? 1 : 0));
                                                if (doubleDrop) {
                                                    spawnFloatingText(mTileX * TILE_SIZE, mTileY * TILE_SIZE, "2x", "#ffff00");
                                                }
                                            }
                                            
                                            const xpGain = XP_VALUES[block] || 0;
                                            if (xpGain > 0) addXp(xpGain, mTileX * TILE_SIZE, mTileY * TILE_SIZE, true); // Skip immediate update
                                            
                                            onQuestProgress('gather', block, 1 + (doubleDrop ? 1 : 0));

                                            onInventoryUpdate({...player});
                                            spawnParticles(mTileX * TILE_SIZE, mTileY * TILE_SIZE, BLOCK_COLORS[block]);
                                            playSound('mine', block);
                                        }
                                    }
                                }
                            }
                        } else if (mouse.current.rightDown) {
                            const selectedItem = activeTool; 
                            if (selectedItem && selectedItem.count > 0 && selectedItem.placeable) {
                                const pLeft = Math.floor(player.x / TILE_SIZE);
                                const pRight = Math.floor((player.x + player.width) / TILE_SIZE);
                                const pTop = Math.floor(player.y / TILE_SIZE);
                                const pBottom = Math.floor((player.y + player.height) / TILE_SIZE);
                                const overlapsPlayer = (mTileX >= pLeft && mTileX <= pRight && mTileY >= pTop && mTileY <= pBottom);

                                // NPC Interaction
                                const nearbyNPC = world.npcs.find(npc => {
                                    const npcTileX = Math.floor(npc.x / TILE_SIZE);
                                    const npcTileY = Math.floor(npc.y / TILE_SIZE);
                                    return Math.abs(npcTileX - mTileX) <= 1 && Math.abs(npcTileY - mTileY) <= 1;
                                });
                                
                                if (nearbyNPC && onNPCInteract) {
                                    if (Date.now() - lastMineTime.current > 200) {
                                        onNPCInteract(nearbyNPC);
                                        lastMineTime.current = Date.now();
                                        playSound('build');
                                    }
                                }
                                // Furnace Interaction
                                else if (targetBlock === BlockType.FURNACE && onFurnaceInteract) {
                                    if (Date.now() - lastMineTime.current > 200) {
                                        onFurnaceInteract(mTileX, mTileY);
                                        lastMineTime.current = Date.now();
                                        playSound('build');
                                    }
                                }
                                // Crop Harvesting
                                const crop = world.crops.find(c => c.x === mTileX && c.y === mTileY);
                                if (crop && crop.growthStage >= 3) {
                                    if (Date.now() - lastMineTime.current > 200) {
                                        // Harvest crop
                                        const cropItem = crop.type === BlockType.WHEAT ? BlockType.WHEAT :
                                                       crop.type === BlockType.CARROT ? BlockType.CARROT :
                                                       BlockType.POTATO;
                                        const cropDef = getItemDef(cropItem);
                                        
                                        // Add to inventory
                                        let added = false;
                                        for (let i = 0; i < player.inventory.length; i++) {
                                            if (player.inventory[i].id === cropItem) {
                                                player.inventory[i].count += 1;
                                                added = true;
                                                break;
                                            }
                                        }
                                        if (!added) {
                                            const emptyIndex = player.inventory.findIndex(i => i.count === 0);
                                            if (emptyIndex !== -1) {
                                                player.inventory[emptyIndex] = {
                                                    ...cropDef,
                                                    id: cropItem,
                                                    count: 1,
                                                    type: cropDef.type || ItemType.CONSUMABLE
                                                } as Item;
                                                added = true;
                                            }
                                        }
                                        
                                        if (added) {
                                            // Remove crop
                                            world.crops = world.crops.filter(c => c !== crop);
                                            onInventoryUpdate({...player});
                                            playSound('mine');
                                            lastMineTime.current = Date.now();
                                        }
                                    }
                                }
                                // Planting Seeds on Farmland
                                else if (targetBlock === BlockType.FARMLAND && selectedItem && 
                                        (selectedItem.id === BlockType.WHEAT_SEEDS || 
                                         selectedItem.id === BlockType.CARROT_SEEDS || 
                                         selectedItem.id === BlockType.POTATO_SEEDS)) {
                                    const existingCrop = world.crops.find(c => c.x === mTileX && c.y === mTileY);
                                    if (!existingCrop && selectedItem.count > 0) {
                                        if (Date.now() - lastMineTime.current > 200) {
                                            const cropType = selectedItem.id === BlockType.WHEAT_SEEDS ? BlockType.WHEAT :
                                                         selectedItem.id === BlockType.CARROT_SEEDS ? BlockType.CARROT :
                                                         BlockType.POTATO;
                                            world.crops.push({
                                                x: mTileX,
                                                y: mTileY,
                                                type: cropType,
                                                growthStage: 0,
                                                growthTimer: 0
                                            });
                                            selectedItem.count--;
                                            if (selectedItem.count <= 0) {
                                                const itemIndex = player.inventory.indexOf(selectedItem);
                                                if (itemIndex !== -1) {
                                                    player.inventory[itemIndex] = { id: BlockType.AIR, name: 'Empty', count: 0, type: ItemType.BLOCK };
                                                }
                                            }
                                            onInventoryUpdate({...player});
                                            playSound('build');
                                            lastMineTime.current = Date.now();
                                        }
                                    }
                                }
                                // Door Toggle
                                else if (targetBlock === BlockType.DOOR_CLOSED || targetBlock === BlockType.DOOR_OPEN) {
                                    if (Date.now() - lastMineTime.current > 200) {
                                        world.layers[mTileY][mTileX] = targetBlock === BlockType.DOOR_CLOSED ? BlockType.DOOR_OPEN : BlockType.DOOR_CLOSED;
                                        playSound('build');
                                        lastMineTime.current = Date.now();
                                        lastSwingTime.current = Date.now();
                                    }
                                }
                                else if (safeGetBlock(world, mTileX, mTileY) === BlockType.AIR && (!overlapsPlayer || selectedItem.placeable === BlockType.TORCH || selectedItem.placeable === BlockType.MUSHROOM || selectedItem.placeable === BlockType.SAPLING || selectedItem.placeable === BlockType.FARMLAND)) {
                                    if (Date.now() - lastMineTime.current > 200) {
                                        if (world.layers[mTileY]) {
                                            world.layers[mTileY][mTileX] = selectedItem.placeable;
                                            lastMineTime.current = Date.now();
                                            lastSwingTime.current = Date.now();

                                            // Invalidate caches when world changes (chunk-based)
                                            invalidateLightingCache(mTileX * TILE_SIZE, mTileY * TILE_SIZE);
                                            invalidateMapCache();

                                            addXp(2, mTileX * TILE_SIZE, mTileY * TILE_SIZE, true); // Skip immediate update
                                            
                                            onQuestProgress('build', selectedItem.placeable, 1);

                                            selectedItem.count--;
                                            
                                            const itemIndex = player.inventory.indexOf(selectedItem);
                                            if (itemIndex !== -1 && selectedItem.count <= 0) {
                                                player.inventory[itemIndex] = { id: BlockType.AIR, name: 'Empty', count: 0, type: ItemType.BLOCK };
                                            }

                                            // Boss Spawn Check (if placing certain items in specific locations)
                                            if (selectedItem.placeable === BlockType.CRYSTAL && mTileY > world.height * 0.6 && world.bosses.length === 0) {
                                                // Spawn Cave Guardian deep underground
                                                world.bosses.push({
                                                    x: mTileX * TILE_SIZE,
                                                    y: (mTileY - 2) * TILE_SIZE,
                                                    vx: 0,
                                                    vy: 0,
                                                    type: 'cave_guardian',
                                                    life: 500,
                                                    maxLife: 500,
                                                    attackCooldown: 0,
                                                    attackPattern: 0,
                                                    phase: 0
                                                });
                                                spawnFloatingText(mTileX * TILE_SIZE, mTileY * TILE_SIZE, "BOSS SPAWNED!", '#ff0000');
                                            } else if (selectedItem.placeable === BlockType.GLOW_TULIP && mTileY < world.height * 0.3 && world.bosses.length === 0) {
                                                // Spawn Forest King on surface
                                                world.bosses.push({
                                                    x: mTileX * TILE_SIZE,
                                                    y: (mTileY - 2) * TILE_SIZE,
                                                    vx: 0,
                                                    vy: 0,
                                                    type: 'forest_king',
                                                    life: 400,
                                                    maxLife: 400,
                                                    attackCooldown: 0,
                                                    attackPattern: 0,
                                                    phase: 0
                                                });
                                                spawnFloatingText(mTileX * TILE_SIZE, mTileY * TILE_SIZE, "BOSS SPAWNED!", '#ff0000');
                                            }

                                            onInventoryUpdate({...player});
                                            playSound('build');
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // --- MOB UPDATE LOOP ---
        // Performance: Use for-loop instead of forEach
        try {
            for (let i = 0; i < world.mobs.length; i++) {
                const mob = world.mobs[i];
                if (!mob) continue;
                const stats = MOB_STATS[mob.type] || MOB_STATS['firefly'];
                
                // RABBIT AI
                if (mob.type === 'rabbit') {
                    // User requested 0.990
                    if (Math.abs(mob.vy) < 0.1 && Math.random() > 0.990) {
                        // Hop
                        mob.vy = -2.8; 
                        mob.vx = (Math.random() - 0.5) * 1.5;
                    }
                    mob.vx *= 0.9; // Friction
                    mob.vy += GRAVITY;
                }
                // BAT AI
                else if (mob.type === 'bat') {
                    const dx = (player.x + player.width/2) - mob.x;
                    const dy = (player.y + player.height/2) - mob.y;
                    const dist = Math.sqrt(dx*dx + dy*dy);
                    if (dist < 300) {
                        mob.vx += (dx / dist) * 0.1;
                        mob.vy += (dy / dist) * 0.1;
                    }
                    mob.vx *= 0.95;
                    mob.vy *= 0.95;
                } 
                // WOLF AI (Aggressive, chases player)
                else if (mob.type === 'wolf') {
                    const dx = (player.x + player.width/2) - mob.x;
                    const dy = (player.y + player.height/2) - mob.y;
                    const dist = Math.sqrt(dx*dx + dy*dy);
                    if (dist < 200) {
                        mob.vx += (dx / dist) * 0.15;
                        if (Math.abs(mob.vy) < 0.1 && Math.random() > 0.98) {
                            mob.vy = -4;
                        }
                    } else if (Math.abs(mob.vx) < 0.5 && Math.random() > 0.95) {
                        mob.vx = (Math.random() - 0.5) * 2;
                    }
                    mob.vx *= 0.92;
                    mob.vy += GRAVITY;
                }
                // SPIDER AI (Fast, climbs)
                else if (mob.type === 'spider') {
                    const dx = (player.x + player.width/2) - mob.x;
                    const dy = (player.y + player.height/2) - mob.y;
                    const dist = Math.sqrt(dx*dx + dy*dy);
                    if (dist < 180) {
                        mob.vx += (dx / dist) * 0.2;
                        // Can climb walls
                        const nextTileX = Math.floor((mob.x + (mob.vx > 0 ? 20 : -5)) / TILE_SIZE);
                        const nextTileY = Math.floor(mob.y / TILE_SIZE);
                        const blockAhead = safeGetBlock(world, nextTileX, nextTileY);
                        if (blockAhead && isSolid(blockAhead)) {
                            mob.vy = -2;
                        }
                    } else if (Math.abs(mob.vx) < 0.5 && Math.random() > 0.96) {
                        mob.vx = (Math.random() - 0.5) * 2.5;
                    }
                    mob.vx *= 0.88;
                    mob.vy += GRAVITY * 0.8; // Slower fall
                }
                // SKELETON AI (Ranged attacker, slower)
                else if (mob.type === 'skeleton') {
                    const dx = (player.x + player.width/2) - mob.x;
                    const dy = (player.y + player.height/2) - mob.y;
                    const dist = Math.sqrt(dx*dx + dy*dy);
                    if (dist < 250 && dist > 80) {
                        // Keep distance
                        mob.vx += (dx / dist) * 0.08;
                    } else if (dist < 80) {
                        // Back away
                        mob.vx -= (dx / dist) * 0.1;
                    } else if (Math.abs(mob.vx) < 0.5 && Math.random() > 0.97) {
                        mob.vx = (Math.random() - 0.5) * 1.5;
                    }
                    mob.vx *= 0.93;
                    mob.vy += GRAVITY;
                }
                // ZOMBIE AI (Slow, persistent)
                else if (mob.type === 'zombie') {
                    const dx = (player.x + player.width/2) - mob.x;
                    const dy = (player.y + player.height/2) - mob.y;
                    const dist = Math.sqrt(dx*dx + dy*dy);
                    if (dist < 300) {
                        mob.vx += (dx / dist) * 0.05; // Very slow
                    } else if (Math.abs(mob.vx) < 0.3 && Math.random() > 0.98) {
                        mob.vx = (Math.random() - 0.5) * 1;
                    }
                    mob.vx *= 0.95;
                    mob.vy += GRAVITY;
                }
                // CREEPER AI (Explosive, approaches then explodes)
                else if (mob.type === 'creeper') {
                    const dx = (player.x + player.width/2) - mob.x;
                    const dy = (player.y + player.height/2) - mob.y;
                    const dist = Math.sqrt(dx*dx + dy*dy);
                    if (dist < 200 && dist > 50) {
                        // Approach player
                        mob.vx += (dx / dist) * 0.08;
                    } else if (dist < 50) {
                        // Close enough - start "charging" (visual indicator)
                        mob.vx *= 0.5; // Slow down
                        // Explode after 2 seconds if still close
                        if (!(mob as any).explodeTimer) (mob as any).explodeTimer = 0;
                        (mob as any).explodeTimer++;
                        if ((mob as any).explodeTimer > 120) { // 2 seconds at 60fps
                            // Explode - damage player
                            const damage = 25;
                            player.health -= damage;
                            spawnFloatingText(mob.x, mob.y, "BOOM!", '#ff0000');
                            spawnParticles(mob.x, mob.y, '#ff0000');
                            world.mobs = world.mobs.filter(m => m !== mob);
                            playSound('build');
                        }
                    } else {
                        (mob as any).explodeTimer = 0;
                    }
                    mob.vx *= 0.9;
                    mob.vy += GRAVITY;
                }
                // SLIME AI (Jumps, splits on death)
                else if (mob.type === 'slime') {
                    if (Math.abs(mob.vy) < 0.1 && Math.random() > 0.97) {
                        const dx = (player.x + player.width/2) - mob.x;
                        const dy = (player.y + player.height/2) - mob.y;
                        const dist = Math.sqrt(dx*dx + dy*dy);
                        if (dist < 200) {
                            mob.vx = (dx / dist) * 2;
                            mob.vy = -3;
                        } else {
                            mob.vx = (Math.random() - 0.5) * 2;
                            mob.vy = -2;
                        }
                    }
                    mob.vx *= 0.9;
                    mob.vy += GRAVITY;
                }
                // ENDERMAN AI (Teleports, avoids water)
                else if (mob.type === 'enderman') {
                    const dx = (player.x + player.width/2) - mob.x;
                    const dy = (player.y + player.height/2) - mob.y;
                    const dist = Math.sqrt(dx*dx + dy*dy);
                    if (dist < 250) {
                        // Check if on water - teleport away
                        const tileX = Math.floor(mob.x / TILE_SIZE);
                        const tileY = Math.floor(mob.y / TILE_SIZE);
                        const blockBelow = safeGetBlock(world, tileX, tileY + 1);
                        if (blockBelow === BlockType.WATER && Math.random() > 0.95) {
                            // Teleport
                            mob.x += (Math.random() - 0.5) * 200;
                            mob.y += (Math.random() - 0.5) * 200;
                        } else {
                            mob.vx += (dx / dist) * 0.1;
                        }
                    } else if (Math.random() > 0.98) {
                        // Random teleport
                        mob.x += (Math.random() - 0.5) * 100;
                        mob.y += (Math.random() - 0.5) * 100;
                    }
                    mob.vx *= 0.92;
                    mob.vy += GRAVITY;
                }
                // GHAST AI (Flying, shoots projectiles)
                else if (mob.type === 'ghast') {
                    const dx = (player.x + player.width/2) - mob.x;
                    const dy = (player.y + player.height/2) - mob.y;
                    const dist = Math.sqrt(dx*dx + dy*dy);
                    if (dist < 400 && dist > 150) {
                        // Float around player
                        mob.vx += (dx / dist) * 0.05;
                        mob.vy += (dy / dist) * 0.05 - 0.1; // Float upward
                    } else if (dist < 150) {
                        // Back away
                        mob.vx -= (dx / dist) * 0.1;
                        mob.vy -= (dy / dist) * 0.1;
                    }
                    mob.vx *= 0.95;
                    mob.vy *= 0.95;
                    // Keep in air
                    if (mob.y < (surfaceLevel - 50) * TILE_SIZE) {
                        mob.vy += 0.1;
                    }
                }
                // CRAWLER AI (Crab, Beetle, Snail)
                else if (mob.type !== 'firefly') {
                    if (Math.abs(mob.vx) < 0.5 && Math.random() > 0.95) mob.vx = (Math.random() - 0.5) * 2;
                    
                    const dx = (player.x + player.width/2) - mob.x;
                    const dy = (player.y + player.height/2) - mob.y;
                    if (Math.sqrt(dx*dx + dy*dy) < 150) {
                        if (dx > 0) mob.vx += 0.1;
                        else mob.vx -= 0.1;
                        
                        const nextTileX = Math.floor((mob.x + (mob.vx > 0 ? 20 : -5)) / TILE_SIZE);
                        const nextTileY = Math.floor(mob.y / TILE_SIZE);
                        const blockAhead = safeGetBlock(world, nextTileX, nextTileY);
                        if (blockAhead && isSolid(blockAhead)) {
                            mob.vy = -3;
                        }
                    }

                    mob.vy += GRAVITY;
                    mob.vx *= 0.9;
                }

                // Firefly Float
                if (mob.type === 'firefly') {
                    mob.vx += (Math.random() - 0.5) * 0.1;
                    mob.vy += (Math.random() - 0.5) * 0.1;
                    mob.vx *= 0.95; 
                    mob.vy *= 0.95;
                }

                if (Math.abs(mob.vx) > stats.speed) mob.vx = mob.vx > 0 ? stats.speed : -stats.speed;
                
                mob.x += mob.vx;
                // Collision X
                let mx = Math.floor(mob.x / TILE_SIZE);
                let my = Math.floor(mob.y / TILE_SIZE);
                if (isSolid(safeGetBlock(world, mx, my) || 0)) {
                    mob.x -= mob.vx;
                    mob.vx = -mob.vx * 0.5;
                }
                
                mob.y += mob.vy;
                // Collision Y
                mx = Math.floor(mob.x / TILE_SIZE);
                my = Math.floor(mob.y / TILE_SIZE);
                if (isSolid(safeGetBlock(world, mx, my) || 0)) {
                    if (mob.vy > 0) mob.y = my * TILE_SIZE - (mob.type === 'rabbit' ? 12 : 16); 
                    mob.vy = 0;
                }
            }
        } catch(e) { /* ignore mob error */ }

        // --- DYNAMIC WORLD EVENTS ---
        // Throttle nature updates - only run every 3 frames
        if (frameCounter.current % 3 === 0) {
            updateNature(world);
        }
        
        // --- NPC UPDATE LOOP ---
        updateNPCs(world, frameCounter.current);
        
        // --- CROP UPDATE LOOP ---
        // Update crops every 5 frames
        // Performance: Use for-loop instead of forEach
        if (frameCounter.current % 5 === 0) {
            for (let i = 0; i < world.crops.length; i++) {
                const crop = world.crops[i];
                if (!crop) continue;
                crop.growthTimer++;
                // Grow every 300 ticks (5 seconds at 60fps)
                if (crop.growthTimer > 300) {
                    crop.growthTimer = 0;
                    if (crop.growthStage < 3) {
                        crop.growthStage++;
                    }
                }
            }
        }
        
        // --- FISHING UPDATE LOOP ---
        // Check if player can start fishing (Fishing Rod equipped and hovering over water)
        const mouseWorldX = cameraX + mouse.current.x / zoom.current;
        const mouseWorldY = cameraY + mouse.current.y / zoom.current;
        const fishingTileX = Math.floor(mouseWorldX / TILE_SIZE);
        const fishingTileY = Math.floor(mouseWorldY / TILE_SIZE);
        const targetBlock = safeGetBlock(world, fishingTileX, fishingTileY);
        const activeTool = player.inventory[player.selectedSlot];
        
        // Start fishing if conditions are met
        if (!player.isFishing && activeTool && activeTool.id === BlockType.FISHING_ROD && targetBlock === BlockType.WATER && !mouse.current.leftDown) {
            player.isFishing = true;
            player.fishingTimer = 0;
            player.fishingProgress = 0;
        }
        
        if (player.isFishing) {
            if (targetBlock !== BlockType.WATER || mouse.current.leftDown) {
                // Stop fishing if not on water anymore or clicking
                player.isFishing = false;
                player.fishingTimer = 0;
                player.fishingProgress = 0;
            } else {
                player.fishingTimer++;
                const fishingDuration = 180 + Math.random() * 120; // 3-5 seconds at 60fps
                player.fishingProgress = Math.min(1, player.fishingTimer / fishingDuration);
                
                // Catch fish!
                if (player.fishingTimer >= fishingDuration) {
                    // Determine fish type
                    const roll = Math.random();
                    let fishType: BlockType;
                    if (roll > 0.95) {
                        fishType = BlockType.CLOWNFISH; // Rare
                    } else if (roll > 0.85) {
                        fishType = BlockType.TUNA; // Uncommon
                    } else if (roll > 0.60) {
                        fishType = BlockType.SALMON; // Common
                    } else {
                        fishType = BlockType.FISH; // Very common
                    }
                    
                    // Add fish to inventory
                    const fishDef = getItemDef(fishType);
                    let added = false;
                    
                    // Try to stack
                    for (let i = 0; i < player.inventory.length; i++) {
                        if (player.inventory[i].id === fishType) {
                            player.inventory[i].count++;
                            added = true;
                            break;
                        }
                    }
                    
                    // Find empty slot
                    if (!added) {
                        const emptyIndex = player.inventory.findIndex(i => i.count === 0);
                        if (emptyIndex !== -1) {
                            player.inventory[emptyIndex] = {
                                ...fishDef,
                                id: fishType,
                                count: 1,
                                type: fishDef.type || ItemType.CONSUMABLE
                            } as Item;
                            added = true;
                        }
                    }
                    
                    if (added) {
                        spawnFloatingText(player.x, player.y - 20, "Caught!", '#00ff00');
                        playSound('mine');
                        onQuestProgress('gather', fishType, 1);
                        onInventoryUpdate({...player});
                    }
                    
                    // Reset fishing
                    player.isFishing = false;
                    player.fishingTimer = 0;
                    player.fishingProgress = 0;
                }
            }
        }
        
        // --- BOSS UPDATE LOOP ---
        // Performance: Use for-loop instead of forEach
        try {
            for (let i = 0; i < world.bosses.length; i++) {
                const boss = world.bosses[i];
                if (!boss) continue;
                const dx = (player.x + player.width/2) - boss.x;
                const dy = (player.y + player.height/2) - boss.y;
                const dist = Math.sqrt(dx*dx + dy*dy);
                
                boss.attackCooldown = Math.max(0, boss.attackCooldown - 1);
                
                if (boss.type === 'cave_guardian') {
                    // Slow, tanky boss that charges
                    if (dist < 400) {
                        if (boss.attackCooldown === 0 && dist < 100) {
                            // Charge attack
                            boss.vx = (dx / dist) * 8;
                            boss.vy = (dy / dist) * 4;
                            boss.attackCooldown = 120;
                            boss.attackPattern = (boss.attackPattern + 1) % 3;
                        } else if (dist > 150) {
                            boss.vx += (dx / dist) * 0.05;
                        }
                    }
                    boss.vx *= 0.95;
                    boss.vy += GRAVITY * 0.5;
                } else if (boss.type === 'forest_king') {
                    // Fast, agile boss
                    if (dist < 500) {
                        if (boss.attackCooldown === 0 && dist < 80) {
                            // Jump attack
                            boss.vy = -6;
                            boss.vx = (dx / dist) * 5;
                            boss.attackCooldown = 90;
                        } else {
                            boss.vx += (dx / dist) * 0.1;
                        }
                    }
                    boss.vx *= 0.92;
                    boss.vy += GRAVITY;
                }
                
                // Update phase based on health
                const healthPercent = boss.life / boss.maxLife;
                if (healthPercent < 0.5 && boss.phase === 0) {
                    boss.phase = 1;
                } else if (healthPercent < 0.25 && boss.phase === 1) {
                    boss.phase = 2;
                }
                
                // Collision
                boss.x += boss.vx;
                let bx = Math.floor(boss.x / TILE_SIZE);
                let by = Math.floor(boss.y / TILE_SIZE);
                if (isSolid(safeGetBlock(world, bx, by) || 0)) {
                    boss.x -= boss.vx;
                    boss.vx = -boss.vx * 0.5;
                }
                
                boss.y += boss.vy;
                bx = Math.floor(boss.x / TILE_SIZE);
                by = Math.floor(boss.y / TILE_SIZE);
                if (isSolid(safeGetBlock(world, bx, by) || 0)) {
                    if (boss.vy > 0) boss.y = by * TILE_SIZE - 32;
                    boss.vy = 0;
                }
            }
        } catch(e) { /* ignore boss error */ }
        
        // --- SPAWN NEW Mobs ---
        // Throttle mob spawning - only check every 60 frames (~1 second at 60fps)
        if (frameCounter.current % 60 === 0 && Math.random() > 0.5) { 
            const mobLimit = 50;
            if (world.mobs.length < mobLimit) {
                 const x = Math.floor(Math.random() * world.width);
                 const y = Math.floor(Math.random() * world.height);
                 if (safeGetBlock(world, x, y) === BlockType.AIR && safeGetBlock(world, x, y+1) !== BlockType.AIR) {
                     const depth = y / world.height;
                     const isDay = world.time > 300 && world.time < 1100;
                     
                     if (depth < 0.25 && isDay) {
                         if (safeGetBlock(world, x, y+1) === BlockType.GRASS) {
                             world.mobs.push({
                                 x: x * TILE_SIZE, y: y * TILE_SIZE, vx: 0, vy: 0,
                                 type: 'rabbit', life: 10
                             });
                         }
                     }
                 }
            }
        }

        for(let i = particles.current.length - 1; i >= 0; i--) {
            const p = particles.current[i];
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.2; 
            p.life -= 0.05;
            if (p.life <= 0) particles.current.splice(i, 1);
        }
        
        for(let i = floatingTexts.current.length - 1; i >= 0; i--) {
            const t = floatingTexts.current[i];
            t.y -= 0.5; 
            t.life -= 0.02;
            if (t.life <= 0) floatingTexts.current.splice(i, 1);
        }

        for(let i = confettiRef.current.length - 1; i >= 0; i--) {
            const c = confettiRef.current[i];
            c.y += c.speed;
            c.x += Math.sin(c.y * 0.05 + c.swayOffset) * 2;
            if (c.y > canvas.height) confettiRef.current.splice(i, 1);
        }
        
        // Performance: Use for-loop instead of forEach
        const cloudsArray = clouds.current;
        for (let i = 0; i < cloudsArray.length; i++) {
            const c = cloudsArray[i];
            if (!c) continue;
            c.x += c.speed;
            if (c.x > canvas.width + 100) {
                c.x = -150;
                c.y = Math.random() * 200;
            }
        }

        world.time += 0.25; 
        if (world.time >= 1440) world.time = 0;
        
        // Mana Regeneration
        if (player.mana < player.maxMana) {
            player.mana = Math.min(player.maxMana, (player.mana || 0) + 0.1);
        }

        // Increment frame counter
        frameCounter.current++;
    } catch (e) {
        console.warn("Update loop error caught", e);
    }
  }, [onInventoryUpdate, isPaused, settings.particlesEnabled, onLevelUp, onQuestProgress]);

  const checkCollision = (player: Player, world: World, axis: 'x' | 'y') => {
    const startX = Math.floor(player.x / TILE_SIZE);
    const endX = Math.floor((player.x + player.width) / TILE_SIZE);
    const startY = Math.floor(player.y / TILE_SIZE);
    const endY = Math.floor((player.y + player.height) / TILE_SIZE);

    for (let y = startY; y <= endY; y++) {
        for (let x = startX; x <= endX; x++) {
            const block = safeGetBlock(world, x, y);
            if (block && isSolid(block)) {
                if (axis === 'x') {
                    if (player.vx > 0) player.x = x * TILE_SIZE - player.width - 0.01;
                    else if (player.vx < 0) player.x = (x + 1) * TILE_SIZE + 0.01;
                    player.vx = 0;
                } else {
                    if (player.vy > 0) {
                        player.y = y * TILE_SIZE - player.height - 0.01;
                        player.isGrounded = true;
                    } else if (player.vy < 0) {
                        player.y = (y + 1) * TILE_SIZE + 0.01;
                    }
                    player.vy = 0;
                }
                return;
            }
        }
    }
  };

  const drawBackground = (ctx: CanvasRenderingContext2D, width: number, height: number, world: World, cameraX: number, cameraY: number) => {
      const { time } = world;
      let r1, g1, b1, r2, g2, b2;
      let starOpacity = 0;
      
      // More vibrant sky colors
      if (time >= 300 && time < 1100) {
           if (time < 420) {
               const p = (time - 300) / 120;
               r1=50 + p*50; g1=20 + p*150; b1=100 + p*155; 
               r2=100 + p*155; g2=50 + p*205; b2=50 + p*205; 
               starOpacity = 1 - p;
           } 
           else if (time > 980) {
               const p = (time - 980) / 120;
               r1=100 - p*50; g1=170 - p*150; b1=255 - p*155; 
               r2=255 + p*0;   g2=255 - p*100; b2=255 - p*200; 
               starOpacity = p;
           } 
           else {
               r1=0; g1=100; b1=200; 
               r2=135; g2=206; b2=235; 
               starOpacity = 0;
           }
      } else {
          r1=5; g1=5; b1=20;
          r2=15; g2=15; b2=40;
          starOpacity = 1;
      }
      
      const gradient = ctx.createLinearGradient(0, 0, 0, height);
      gradient.addColorStop(0, `rgb(${Math.floor(r1)},${Math.floor(g1)},${Math.floor(b1)})`);
      gradient.addColorStop(1, `rgb(${Math.floor(r2)},${Math.floor(g2)},${Math.floor(b2)})`);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);

      if (starOpacity > 0) {
          ctx.fillStyle = `rgba(255, 255, 255, ${starOpacity})`;
          // Performance: Use for-loop instead of forEach
          const starsArray = stars.current;
          for (let i = 0; i < starsArray.length; i++) {
              const star = starsArray[i];
              if (!star) continue;
              const flicker = Math.sin((Date.now() / 200) + star.twinkleOffset) * 0.3 + 0.7;
              ctx.globalAlpha = starOpacity * flicker;
              ctx.beginPath();
              ctx.arc(star.x * width, star.y * height, star.size, 0, Math.PI * 2);
              ctx.fill();
          }
          ctx.globalAlpha = 1.0;
      }

      const cx = width / 2;
      const cy = height * 0.8;
      const orbitRadius = width * 0.45;
      const angle = ((time - 360) / 1440) * Math.PI * 2;
      const sunX = cx + Math.cos(angle) * orbitRadius;
      const sunY = cy + Math.sin(angle) * orbitRadius;

      if (sunY < height + 150) {
          const isSun = time > 300 && time < 1000;
          const color = isSun ? '#FFD700' : '#F4F6F0';
          const glowColor = isSun ? 'rgba(255, 200, 0, 0.4)' : 'rgba(200, 200, 255, 0.2)';
          
          ctx.shadowBlur = 40;
          ctx.shadowColor = color;
          
          const grad = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 100);
          grad.addColorStop(0, glowColor);
          grad.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(sunX, sunY, 100, 0, Math.PI*2);
          ctx.fill();

          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(sunX, sunY, isSun ? 40 : 25, 0, Math.PI*2);
          ctx.fill();
          ctx.shadowBlur = 0;
      }

      ctx.fillStyle = `rgba(255, 255, 255, ${time > 300 && time < 1100 ? 0.6 : 0.2})`;
      // Performance: Use for-loop instead of forEach
      const cloudsArray = clouds.current;
      for (let i = 0; i < cloudsArray.length; i++) {
          const cloud = cloudsArray[i];
          if (!cloud) continue;
          ctx.beginPath();
          ctx.ellipse(cloud.x, cloud.y, cloud.width, 30, 0, 0, Math.PI * 2);
          ctx.fill();
      }

      // --- IMPROVED MOUNTAIN RENDERING ---
      // Uses vertical strips for 100% stability (no lineTo crashes)
      
      const drawMountainLayer = (
          colorTop: string, 
          colorBottom: string, 
          parallaxSpeed: number, 
          baseHeight: number, 
          amplitude: number,
          frequency: number,
          hasSnow: boolean
        ) => {
          const xOffset = (cameraX * parallaxSpeed);
          const stripWidth = 4; // Width of each strip (performance vs detail tradeoff)
          
          // Pre-calculate gradient is tricky per strip, so we calculate color based on Y or use global opacity
          
          for (let x = 0; x < width; x += stripWidth) {
              const worldX = xOffset + x;
              // Mix sines for organic shape
              const noise = Math.sin(worldX * frequency) + Math.sin(worldX * frequency * 2.5) * 0.5;
              const h = baseHeight + (noise * amplitude);
              const mountainTopY = height - h;
              
              if (mountainTopY < height) {
                  // Mountain Body
                  ctx.fillStyle = colorBottom; 
                  ctx.fillRect(x, mountainTopY, stripWidth, h);
                  
                  // Snow Cap
                  if (hasSnow && h > baseHeight + amplitude * 0.5) {
                      // Noise for snow line
                      const snowNoise = Math.sin(worldX * 0.05) * 10;
                      ctx.fillStyle = 'white';
                      ctx.fillRect(x, mountainTopY, stripWidth, (h - (baseHeight + amplitude * 0.5)) + snowNoise);
                  }
              }
          }
      };

      const isNight = time < 300 || time > 1100;
      
      // Far Layer (Majestic, White Peaks)
      // Darker, bluer colors for atmosphere
      const farColor = isNight ? '#0d1b2a' : '#283593';
      drawMountainLayer(farColor, farColor, 0.1, 200, 150, 0.002, true);

      // Mid Layer (Rolling Hills)
      const midColor = isNight ? '#1b5e20' : '#2e7d32'; 
      drawMountainLayer(midColor, midColor, 0.3, 100, 50, 0.005, false);
      
      // Near Layer (Detailed Silhouette)
      const nearColor = isNight ? '#004d40' : '#43a047';
      drawMountainLayer(nearColor, nearColor, 0.6, 50, 30, 0.01, false);
  };

  const drawPlayer = (ctx: CanvasRenderingContext2D, player: Player, cameraX: number, cameraY: number, activeItem: Item) => {
    // FIX: Draw at world coordinates, do NOT subtract cameraX/cameraY because we used ctx.scale/translate already?
    // Wait, in draw() we do:
    // ctx.save();
    // ctx.scale(zoom, zoom);
    // WE DO NOT DO ctx.translate(-cameraX, -cameraY) in draw() !!!
    // We only scale.
    // So we MUST subtract cameraX/cameraY manually for entities.
    
    // HOWEVER, in the previous turn "fix", I removed the subtraction which caused them to disappear because I THOUGHT I was translating.
    // But looking at draw(), I see:
    // ctx.save();
    // ctx.scale(zoom.current, zoom.current);
    // ... drawBackground ...
    // ... draw blocks with screenX = wx * TILE - cameraX ...
    
    // So yes, we DO need to subtract cameraX/Y.
    // The previous prompt said "The canvas is already shifted...". That was a hallucination/mistake in reasoning.
    // The code shows manual subtraction for blocks: `const screenX = (wx * TILE_SIZE - cameraX) | 0;`
    // So entities MUST also subtract cameraX.
    
    // Re-adding camera subtraction.
    const screenX = Math.floor(player.x - cameraX);
    const screenY = Math.floor(player.y - cameraY);
    const centerX = screenX + player.width / 2;
    const centerY = screenY + player.height / 2;

    // Calculate Swing Animation
    const swingDuration = 200; // ms
    const timeSinceSwing = Date.now() - lastSwingTime.current;
    let swingRotation = 0;
    
    if (timeSinceSwing < swingDuration) {
        const progress = timeSinceSwing / swingDuration; // 0 to 1
        // Swing from -70deg to +60deg relative to base angle
        const startAngle = -Math.PI / 2.5;
        const endAngle = Math.PI / 3;
        // Ease out cubic
        const p = 1 - Math.pow(1 - progress, 3);
        swingRotation = startAngle + (endAngle - startAngle) * p;
    }

    ctx.save();
    ctx.translate(centerX, centerY);
    
    // Player Light Emission (Holding Torch)
    if (activeItem && getItemDef(activeItem.id as number).emission) {
         const time = Date.now() / 1000;
         const flicker = getFireFlicker(time, 0);
         const radius = 90 * flicker; 
         const grad = ctx.createRadialGradient(0, 0, 5, 0, 0, radius);
         
         if (activeItem.id === BlockType.GLOW_TULIP) {
            grad.addColorStop(0, "rgba(100, 255, 255, 0.4)");
            grad.addColorStop(1, "rgba(0, 100, 255, 0)");
         } else {
            grad.addColorStop(0, "rgba(255, 200, 100, 0.4)");
            grad.addColorStop(1, "rgba(255, 100, 0, 0)");
         }
         
         ctx.save();
         ctx.globalCompositeOperation = 'screen'; 
         ctx.fillStyle = grad;
         ctx.beginPath();
         ctx.arc(0, 0, radius, 0, Math.PI * 2);
         ctx.fill();
         ctx.restore();
    }

    if (!player.facingRight) ctx.scale(-1, 1);

    const skinColor = '#ffdbac';
    const skinShadow = '#e0b084';
    
    const shirtColor = player.equipment.body ? BLOCK_COLORS[player.equipment.body.id as number] : '#b71c1c'; 
    const shirtShadow = player.equipment.body ? '#555' : '#7f0000'; 
    const pantsColor = player.equipment.legs ? BLOCK_COLORS[player.equipment.legs.id as number] : '#263238'; 
    const pantsShadow = player.equipment.legs ? '#333' : '#10191e';
    const shoeColor = '#3e2723'; 
    const helmetColor = player.equipment.head ? BLOCK_COLORS[player.equipment.head.id as number] : null;
    const hairColor = '#5d4037'; 

    const drawLimb = (x: number, y: number, w: number, h: number, color: string, shadow: string) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = shadow;
        ctx.fillRect(x, y, 2, h); 
    };

    ctx.save();
    ctx.translate(0, 10);
    ctx.rotate(Math.sin(player.walkCycle) * 0.5); 
    drawLimb(-4, 0, 6, 12, pantsColor, pantsShadow);
    ctx.fillStyle = shoeColor;
    ctx.fillRect(-4, 12, 6, 2);
    ctx.restore();

    ctx.save();
    ctx.translate(-2, -6);
    ctx.rotate(-Math.sin(player.walkCycle) * 0.8); 
    drawLimb(-3, 0, 5, 8, shirtColor, shirtShadow);
    ctx.fillStyle = skinColor;
    ctx.fillRect(-3, 8, 5, 5);
    ctx.restore();

    drawLimb(-6, -10, 12, 20, shirtColor, shirtShadow);
    ctx.fillStyle = skinColor;
    ctx.fillRect(-2, -12, 4, 2);

    ctx.save();
    ctx.translate(0, -12); 
    
    ctx.fillStyle = skinColor;
    ctx.fillRect(-7, -12, 14, 14);
    ctx.fillStyle = skinShadow;
    ctx.fillRect(-7, 0, 14, 2);

    if (!helmetColor) {
        ctx.fillStyle = hairColor;
        ctx.fillRect(-8, -14, 16, 4); 
        ctx.fillRect(-8, -14, 4, 14); 
        ctx.fillRect(4, -14, 2, 4);   
    }

    ctx.fillStyle = '#fff'; 
    ctx.fillRect(2, -8, 4, 3);
    ctx.fillStyle = '#3d5afe'; 
    ctx.fillRect(4, -8, 2, 3);
    
    if (helmetColor) {
        ctx.fillStyle = helmetColor;
        ctx.fillRect(-8, -14, 16, 6); 
        ctx.fillRect(-8, -14, 6, 16);
        ctx.fillRect(4, -14, 4, 6);
    }
    ctx.restore();

    ctx.save();
    ctx.translate(0, 10);
    ctx.rotate(-Math.sin(player.walkCycle) * 0.5);
    drawLimb(-4, 0, 6, 12, pantsColor, pantsShadow);
    ctx.fillStyle = shoeColor;
    ctx.fillRect(-4, 12, 6, 2);
    ctx.restore();

    // --- ARM & TOOL RENDERING ---
    ctx.save();
    ctx.translate(0, -6); 
    let localArmAngle = player.armAngle;
    if (!player.facingRight) localArmAngle = Math.PI - localArmAngle;
    
    // Apply swing rotation to the arm
    ctx.rotate(localArmAngle + swingRotation);

    drawLimb(-3, -2, 6, 8, shirtColor, shirtShadow);
    ctx.fillStyle = skinColor;
    ctx.fillRect(-3, 6, 6, 6);
    
    // Draw Active Tool (Auto-selected or Selected)
    if (activeItem && activeItem.count > 0 && activeItem.type !== ItemType.BLOCK && activeItem.type !== ItemType.MATERIAL) {
        const toolColor = BLOCK_COLORS[activeItem.id as number] || '#8d6e63';
        
        ctx.save();
        ctx.translate(0, 10); 
        ctx.rotate(-Math.PI/2); 
        
        ctx.fillStyle = '#5d4037'; 
        ctx.fillRect(0, -2, 14, 4);
        
        ctx.fillStyle = toolColor;
        
        if (activeItem.name.includes("Pickaxe")) {
             ctx.beginPath();
             ctx.moveTo(10, -2);
             ctx.quadraticCurveTo(14, -10, 4, -8); 
             ctx.lineTo(6, -2);
             ctx.lineTo(6, 2);
             ctx.lineTo(4, 8); 
             ctx.quadraticCurveTo(14, 10, 10, 2);
             ctx.fill();
        } else if (activeItem.name.includes("Axe")) {
             ctx.fillRect(10, -6, 6, 12);
             ctx.fillStyle = '#444'; 
             ctx.fillRect(14, -6, 2, 12);
        } else if (activeItem.name.includes("Sword")) {
             ctx.fillStyle = toolColor;
             ctx.fillRect(4, -3, 18, 6);
             ctx.fillStyle = '#444'; 
             ctx.fillRect(4, -6, 4, 12);
        } else if (activeItem.id === BlockType.BOW) {
             ctx.strokeStyle = '#5d4037';
             ctx.lineWidth = 2;
             ctx.beginPath();
             ctx.arc(8, 0, 10, Math.PI * 0.5, Math.PI * 1.5);
             ctx.stroke();
             ctx.strokeStyle = '#eee';
             ctx.lineWidth = 1;
             ctx.beginPath();
             ctx.moveTo(8, -10);
             ctx.lineTo(8, 10);
             ctx.stroke();
        }

        // Draw Slash / Swoosh Effect
        if (timeSinceSwing < swingDuration && activeItem.type === ItemType.WEAPON) {
             ctx.save();
             ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
             ctx.beginPath();
             ctx.arc(0, 0, 28, -Math.PI/4, Math.PI/4); // Outer arc
             ctx.arc(0, 0, 20, Math.PI/4, -Math.PI/4, true); // Inner arc
             ctx.fill();
             ctx.restore();
        }

        ctx.restore();
    }
    // Draw Block in Hand (if placing)
    else if (activeItem && activeItem.type === ItemType.BLOCK) {
         ctx.save();
         ctx.translate(6, 4); 
         ctx.rotate(-Math.PI/4);
         ctx.fillStyle = BLOCK_COLORS[activeItem.id as number];
         ctx.fillRect(-4, -4, 8, 8);
         // Mini-bevel
         ctx.fillStyle = 'rgba(255,255,255,0.3)';
         ctx.fillRect(-4, -4, 8, 2);
         ctx.fillRect(-4, -4, 2, 8);
         ctx.restore();
    }

    ctx.restore();

    ctx.restore();
  };

  const drawParticles = (ctx: CanvasRenderingContext2D, cameraX: number, cameraY: number) => {
      if (!settings.particlesEnabled) return;
      // Performance: Use for-loop instead of forEach
      const particlesArray = particles.current;
      for (let i = 0; i < particlesArray.length; i++) {
          const p = particlesArray[i];
          if (!p) continue;
          // If particle color implies emission (bright colors), draw with screen blend
          const isEmissive = p.color === '#ff5722' || p.color === '#ffeb3b' || p.color === '#00e5ff';
          
          if (isEmissive) {
              ctx.save();
              ctx.globalCompositeOperation = 'screen';
              ctx.fillStyle = p.color;
              ctx.fillRect(p.x - cameraX, p.y - cameraY, 4, 4);
              ctx.restore();
          } else {
              ctx.fillStyle = p.color;
              ctx.fillRect(p.x - cameraX, p.y - cameraY, 4, 4);
          }
      }
  };

  const drawFloatingText = (ctx: CanvasRenderingContext2D, cameraX: number, cameraY: number) => {
      ctx.font = '10px "Press Start 2P"';
      ctx.textAlign = 'center';
      // Performance: Use for-loop instead of forEach
      const texts = floatingTexts.current;
      for (let i = 0; i < texts.length; i++) {
          const t = texts[i];
          if (!t) continue;
          ctx.fillStyle = 'black';
          ctx.fillText(t.text, t.x - cameraX + 2, t.y - cameraY + 2); // Shadow
          ctx.fillStyle = t.color;
          ctx.fillText(t.text, t.x - cameraX, t.y - cameraY);
      }
  };
  
  const drawMiniMap = (ctx: CanvasRenderingContext2D, width: number, player: Player, world: World) => {
      // Use cached map image for performance
      const mapCanvas = getMapImage(world) || mapCanvasRef.current;
      if (!settings.showMiniMap || !mapCanvas) return;
      
      const mapW = 150;
      const mapH = 100;
      const padding = 10;
      const mapX = width - mapW - padding;
      const mapY = padding;
      
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.strokeRect(mapX, mapY, mapW, mapH);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(mapX, mapY, mapW, mapH);
      
      ctx.drawImage(mapCanvas, mapX, mapY, mapW, mapH);
      
      const px = (player.x / (world.width * TILE_SIZE)) * mapW;
      const py = (player.y / (world.height * TILE_SIZE)) * mapH;
      ctx.fillStyle = 'red';
      ctx.fillRect(mapX + px - 2, mapY + py - 2, 4, 4);
  };
  
  const drawFullMap = (ctx: CanvasRenderingContext2D, width: number, height: number, player: Player, world: World) => {
      // Use cached map image for performance
      const mapCanvas = getMapImage(world) || mapCanvasRef.current;
      if (!showFullMap || !mapCanvas) return;
      
      ctx.fillStyle = 'rgba(0,0,0,0.8)';
      ctx.fillRect(0,0,width,height);
      
      const scale = Math.min(width / world.width, height / world.height) * 0.9;
      const drawW = world.width * scale;
      const drawH = world.height * scale;
      const offsetX = (width - drawW) / 2;
      const offsetY = (height - drawH) / 2;
      
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(mapCanvas, offsetX, offsetY, drawW, drawH);
      
      const px = (player.x / (world.width * TILE_SIZE)) * drawW;
      const py = (player.y / (world.height * TILE_SIZE)) * drawH;
      ctx.fillStyle = 'red';
      ctx.beginPath();
      ctx.arc(offsetX + px, offsetY + py, 5, 0, Math.PI*2);
      ctx.fill();
      
      ctx.fillStyle = 'white';
      ctx.font = '20px "Press Start 2P"';
      ctx.textAlign = 'center';
      ctx.fillText("World Map", width/2, 50);
  };

  // drawDetailedBlock wurde entfernt - jetzt wird die verbesserte Version aus BlockRenderer verwendet

  const draw = useCallback(() => {
    try {
        const canvas = canvasRef.current;
        if (!canvas) return;
        
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;
        const player = playerRef.current;
        const world = worldRef.current;
        if (!player || !world) {
            // If world/player not ready, fill with black and return
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, canvas.width || window.innerWidth, canvas.height || window.innerHeight);
            return;
        }

        // Performance: Cache Zeit einmal pro Frame
        const currentTime = Date.now();
        setCachedTime(currentTime);
        const currentTimeSeconds = currentTime / 1000;
        
        // Update performance monitor
        performanceMonitor.update(currentTime);
        performanceMonitor.resetMetrics();

        // Force sanitize camera inputs just in case
        if (!Number.isFinite(player.x)) player.x = 0;
        if (!Number.isFinite(player.y)) player.y = 0;

        // Set canvas size - use getBoundingClientRect for accurate size
        const rect = canvas.getBoundingClientRect();
        const targetWidth = rect.width || window.innerWidth;
        const targetHeight = rect.height || window.innerHeight;
        
        if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
            canvas.width = targetWidth;
            canvas.height = targetHeight;
            ctx.imageSmoothingEnabled = false;
        }

        const effectiveWidth = canvas.width / zoom.current;
        const effectiveHeight = canvas.height / zoom.current;

        const cameraX = (Math.floor(player.x - effectiveWidth / 2) | 0) || 0;
        const cameraY = (Math.floor(player.y - effectiveHeight / 2) | 0) || 0;

        ctx.save();
        ctx.scale(zoom.current, zoom.current);

        // Render Guard - Use cached lighting for performance
        const lighting = getCachedLighting(world, cameraX, cameraY, effectiveWidth, effectiveHeight);

        drawBackground(ctx, effectiveWidth, effectiveHeight, world, cameraX, cameraY);

        // Performance: Batch rendering for standard blocks
        const batches = groupBlocksByType(world, lighting, cameraX, cameraY, effectiveWidth, effectiveHeight);
        
        // Debug: Check if batches have blocks
        let totalBlocksInBatches = 0;
        for (const [blockType, batch] of batches) {
            totalBlocksInBatches += batch.positions.length;
        }
        if (totalBlocksInBatches === 0 && batches.size > 0) {
            console.warn('Batches exist but have no positions!');
        }
        
        const blocksRendered = renderBatchedBlocks(ctx, world, batches);
        performanceMonitor.blocksRendered = blocksRendered;
        
        // Debug: Log if no blocks rendered
        if (blocksRendered === 0 && totalBlocksInBatches > 0) {
            console.warn('No blocks rendered despite batches having positions!', {
                batchesSize: batches.size,
                totalBlocksInBatches
            });
        }
        
        // Track which blocks were rendered in batch (for skipping in the detailed render loop)
        const renderedInBatch = new Set<string>();
        for (const [blockType, batch] of batches) {
            if (!needsCustomRendering(blockType)) {
                for (const pos of batch.positions) {
                    renderedInBatch.add(`${pos.wx},${pos.wy}`);
                }
            }
        }

        // Render custom blocks and walls that need special handling
        for (let ly = 0; ly < lighting.height; ly++) {
            for (let lx = 0; lx < lighting.width; lx++) {
                const wx = (lighting.startX + lx) | 0;
                const wy = (lighting.startY + ly) | 0;
                
                const block = safeGetBlock(world, wx, wy);
                const wall = world.wallLayer[wy]?.[wx];

                const screenX = (wx * TILE_SIZE - cameraX) | 0;
                const screenY = (wy * TILE_SIZE - cameraY) | 0;
                
                // Enhanced frustum culling
                if (screenX < -TILE_SIZE || screenX > effectiveWidth || screenY < -TILE_SIZE || screenY > effectiveHeight) continue;
                
                // Skip blocks that were already rendered in batch
                if (block && block !== BlockType.AIR && !needsCustomRendering(block) && renderedInBatch.has(`${wx},${wy}`)) continue;

                // --- BACKGROUND WALL RENDERING ---
                if (wall !== BlockType.AIR && block === BlockType.AIR) {
                    const baseColor = BLOCK_COLORS[wall];
                    ctx.fillStyle = baseColor;
                    ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)'; 
                    ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                    
                    // Wall Depth (Inner Shadow)
                    ctx.fillStyle = 'rgba(0,0,0,0.5)';
                    if (isSolid(safeGetBlock(world, wx, wy-1) || 0)) {
                         ctx.fillRect(screenX, screenY, TILE_SIZE, 4);
                    }
                    if (isSolid(safeGetBlock(world, wx-1, wy) || 0)) {
                         ctx.fillRect(screenX, screenY, 4, TILE_SIZE);
                    }
                    if (isSolid(safeGetBlock(world, wx+1, wy) || 0)) {
                         ctx.fillRect(screenX + TILE_SIZE - 4, screenY, 4, TILE_SIZE);
                    }
                }

                if (block && block !== BlockType.AIR) {
                    if (block === BlockType.WATER) {
                        ctx.fillStyle = 'rgba(33, 150, 243, 0.6)';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        continue;
                    }

                    // --- CUSTOM ASSET RENDERING ---
                    if (block === BlockType.SAPLING) {
                        ctx.fillStyle = '#66bb6a';
                        ctx.fillRect(screenX + 6, screenY + 4, 4, 12);
                        // Leaf
                        ctx.fillStyle = '#4caf50';
                        ctx.fillRect(screenX + 8, screenY + 4, 4, 4);
                        continue;
                    }
                    if (block === BlockType.CHEST) {
                        const chestW = 12;
                        const chestH = 10;
                        const offX = (TILE_SIZE - chestW) / 2;
                        const offY = TILE_SIZE - chestH;

                        // Base (Wood)
                        ctx.fillStyle = '#8d6e63'; 
                        ctx.fillRect(screenX + offX, screenY + offY, chestW, chestH);

                        // Lid Top (Lighter Wood)
                        ctx.fillStyle = '#a1887f';
                        ctx.fillRect(screenX + offX, screenY + offY, chestW, 3);

                        // Outline / Bands (Dark Brown)
                        ctx.fillStyle = '#3e2723';
                        ctx.fillRect(screenX + offX + 1, screenY + offY, 2, chestH);
                        ctx.fillRect(screenX + offX + chestW - 3, screenY + offY, 2, chestH);
                        ctx.fillRect(screenX + offX, screenY + offY + 3, chestW, 1);
                        
                        // Lock (Gold)
                        ctx.fillStyle = '#ffc107';
                        ctx.fillRect(screenX + offX + 5, screenY + offY + 2, 2, 3);

                        continue;
                    }
                    if (block === BlockType.CANDLE) {
                        const offX = 4;
                        const offY = 2;
                        
                        // Stand
                        ctx.fillStyle = '#ffd700';
                        ctx.fillRect(screenX + offX, screenY + offY + 6, 8, 8);
                        
                        // Wax
                        ctx.fillStyle = '#fff';
                        ctx.fillRect(screenX + offX + 3, screenY + offY, 2, 6);
                        
                        // Flame
                        // Performance: Verwende gecachte Zeit
                        const flicker = getFireFlicker(currentTimeSeconds, wx * 10 + wy);
                        ctx.fillStyle = '#ff3d00';
                        ctx.fillRect(screenX + offX + 3, screenY + offY - 2, 2, 2);

                         // Candle Halo (Screen Space)
                        const radius = 50 * flicker; 
                        const grad = ctx.createRadialGradient(
                            screenX + TILE_SIZE/2, screenY + TILE_SIZE/2, 2,
                            screenX + TILE_SIZE/2, screenY + TILE_SIZE/2, radius
                        );
                        grad.addColorStop(0, "rgba(255, 200, 50, 0.3)");
                        grad.addColorStop(1, "rgba(255, 100, 0, 0)");
                        
                        ctx.fillStyle = grad;
                        ctx.fillRect(screenX - radius, screenY - radius, radius*2, radius*2);
                        continue;
                    }
                    if (block === BlockType.STALACTITE) {
                        ctx.fillStyle = '#757575';
                        ctx.beginPath();
                        ctx.moveTo(screenX, screenY);
                        ctx.lineTo(screenX + TILE_SIZE, screenY);
                        ctx.lineTo(screenX + TILE_SIZE/2, screenY + TILE_SIZE);
                        ctx.fill();
                        continue;
                    }
                    if (block === BlockType.STALAGMITE) {
                        ctx.fillStyle = '#757575';
                        ctx.beginPath();
                        ctx.moveTo(screenX, screenY + TILE_SIZE);
                        ctx.lineTo(screenX + TILE_SIZE, screenY + TILE_SIZE);
                        ctx.lineTo(screenX + TILE_SIZE/2, screenY);
                        ctx.fill();
                        continue;
                    }
                    
                    if (block === BlockType.TORCH) {
                        // Performance: Verwende gecachte Zeit
                        const flicker = getFireFlicker(currentTimeSeconds, wx * 5 + wy);
                        
                        // Stick
                        ctx.fillStyle = '#8d6e63'; 
                        ctx.fillRect(screenX + 6, screenY + 4, 4, 10);
                        
                        // Flame
                        ctx.fillStyle = '#ff5722'; 
                        ctx.fillRect(screenX + 5, screenY, 6, 6);
                        ctx.fillStyle = Math.random() > 0.5 ? '#ffeb3b' : '#ff9800'; 
                        ctx.fillRect(screenX + 7, screenY + 2, 2, 2);

                        // Atmospheric Halo (Screen Space, Warm)
                        const radius = 90 * flicker; 
                        const grad = ctx.createRadialGradient(
                            screenX + TILE_SIZE/2, screenY + TILE_SIZE/2, 2,
                            screenX + TILE_SIZE/2, screenY + TILE_SIZE/2, radius
                        );
                        grad.addColorStop(0, "rgba(255, 160, 40, 0.4)"); 
                        grad.addColorStop(0.4, "rgba(255, 80, 10, 0.2)"); 
                        grad.addColorStop(1, "rgba(255, 60, 0, 0)"); 
                        
                        ctx.fillStyle = grad;
                        ctx.fillRect(screenX - radius, screenY - radius, radius*2, radius*2);

                        continue;
                    }

                    // --- STANDARD BLOCK RENDERING WITH VOLUME ---
                    let baseColor = BLOCK_COLORS[block];
                    if (block === BlockType.GRASS) baseColor = BLOCK_COLORS[BlockType.DIRT];
                    
                    if (block === BlockType.VINE) {
                        ctx.fillStyle = '#388e3c';
                        ctx.fillRect(screenX + 6, screenY, 4, TILE_SIZE);
                        continue;
                    }
                    if (block === BlockType.MUSHROOM) {
                        ctx.fillStyle = 'red';
                        ctx.beginPath();
                        ctx.arc(screenX + 8, screenY + 12, 4, 0, Math.PI, true);
                        ctx.fill();
                        ctx.fillStyle = 'white';
                        ctx.fillRect(screenX + 6, screenY + 12, 4, 4);
                        continue;
                    }
                    if (block === BlockType.GLOW_TULIP) {
                        // Performance: Verwende gecachte Zeit
                        const flicker = Math.sin(currentTimeSeconds * 2) * 0.2 + 1.0;
                        
                        ctx.fillStyle = '#00e5ff';
                        ctx.fillRect(screenX + 6, screenY + 8, 4, 4);
                        ctx.fillStyle = '#00ff00';
                        ctx.fillRect(screenX + 7, screenY + 12, 2, 4);

                        // Cold Halo
                        const radius = 70 * flicker; 
                        const grad = ctx.createRadialGradient(
                            screenX + TILE_SIZE/2, screenY + TILE_SIZE/2, 2,
                            screenX + TILE_SIZE/2, screenY + TILE_SIZE/2, radius
                        );
                        grad.addColorStop(0, "rgba(0, 255, 255, 0.4)"); 
                        grad.addColorStop(1, "rgba(0, 0, 255, 0)"); 
                        
                        ctx.fillStyle = grad;
                        ctx.fillRect(screenX - radius, screenY - radius, radius*2, radius*2);

                        continue;
                    }
                    if (block === BlockType.ANVIL) {
                        ctx.fillStyle = '#424242';
                        ctx.fillRect(screenX + 2, screenY + 8, 12, 8);
                        ctx.fillStyle = '#616161';
                        ctx.fillRect(screenX + 4, screenY + 4, 8, 4);
                        ctx.fillStyle = '#757575';
                        ctx.fillRect(screenX + 6, screenY, 4, 4);
                        continue;
                    }
                    if (block === BlockType.FURNACE) {
                        ctx.fillStyle = '#616161';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        ctx.fillStyle = '#424242';
                        ctx.fillRect(screenX + 2, screenY + 2, 12, 12);
                        // Fire glow
                        // Performance: Verwende gecachte Zeit
                        const flicker = getFireFlicker(currentTimeSeconds, wx * 5 + wy);
                        ctx.fillStyle = `rgba(255, 100, 0, ${0.3 * flicker})`;
                        ctx.fillRect(screenX + 4, screenY + 10, 8, 4);
                        continue;
                    }
                    if (block === BlockType.FARMLAND) {
                        ctx.fillStyle = '#8d6e63';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        // Farmland texture - rows
                        ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
                        for (let i = 0; i < 4; i++) {
                            ctx.fillRect(screenX, screenY + i * 4, TILE_SIZE, 1);
                        }
                        continue;
                    }
                    if (block === BlockType.CACTUS) {
                        ctx.fillStyle = '#4caf50';
                        ctx.fillRect(screenX + 4, screenY, 8, TILE_SIZE);
                        ctx.fillStyle = '#2e7d32';
                        ctx.fillRect(screenX + 4, screenY, 8, 2);
                        continue;
                    }
                    if (block === BlockType.SNOW_BLOCK) {
                        ctx.fillStyle = '#ffffff';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        ctx.fillStyle = 'rgba(200, 200, 255, 0.3)';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        continue;
                    }
                    if (block === BlockType.CORAL) {
                        ctx.fillStyle = '#ff5722';
                        ctx.beginPath();
                        ctx.arc(screenX + TILE_SIZE/2, screenY + TILE_SIZE, 6, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.fillStyle = '#ff8a65';
                        ctx.beginPath();
                        ctx.arc(screenX + TILE_SIZE/2, screenY + TILE_SIZE - 2, 4, 0, Math.PI * 2);
                        ctx.fill();
                        continue;
                    }
                    if (block === BlockType.HELLSTONE) {
                        ctx.fillStyle = '#8b0000';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        ctx.fillStyle = '#ff0000';
                        ctx.fillRect(screenX + 2, screenY + 2, 4, 4);
                        continue;
                    }
                    if (block === BlockType.SOUL_SAND) {
                        ctx.fillStyle = '#3e2723';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        ctx.fillStyle = 'rgba(100, 100, 100, 0.5)';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        continue;
                    }
                    if (block === BlockType.LAVA) {
                        // Performance: Verwende gecachte Zeit
                        const flicker = getFireFlicker(currentTimeSeconds, wx * 5 + wy);
                        ctx.fillStyle = `rgba(255, 69, 0, ${0.8 + flicker * 0.2})`;
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        ctx.fillStyle = '#ff4500';
                        ctx.fillRect(screenX + 2, screenY + 2, 4, 4);
                        continue;
                    }
                    if (block === BlockType.JUNGLE_LOG) {
                        ctx.fillStyle = '#3e2723';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        ctx.fillStyle = '#2e1a1a';
                        ctx.fillRect(screenX, screenY, 2, TILE_SIZE);
                        continue;
                    }
                    if (block === BlockType.JUNGLE_LEAVES) {
                        ctx.fillStyle = '#1b5e20';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, 2);
                        continue;
                    }
                    if (block === BlockType.BAMBOO) {
                        ctx.fillStyle = '#8bc34a';
                        ctx.fillRect(screenX + 6, screenY, 4, TILE_SIZE);
                        ctx.fillStyle = '#689f38';
                        ctx.fillRect(screenX + 6, screenY, 4, 2);
                        continue;
                    }
                    if (block === BlockType.ENCHANTING_TABLE) {
                        ctx.fillStyle = '#6a1b9a';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        ctx.fillStyle = '#8e24aa';
                        ctx.fillRect(screenX + 2, screenY + 2, 12, 12);
                        // Magic glow
                        // Performance: Verwende gecachte Zeit
                        const glow = Math.sin(currentTimeSeconds * 3) * 0.3 + 0.7;
                        ctx.fillStyle = `rgba(156, 39, 176, ${0.4 * glow})`;
                        ctx.fillRect(screenX + 4, screenY + 4, 8, 8);
                        continue;
                    }
                    if (block === BlockType.BREWING_STAND) {
                        ctx.fillStyle = '#6d4c41';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        // Stand base
                        ctx.fillStyle = '#5d4037';
                        ctx.fillRect(screenX + 4, screenY + 10, 8, 4);
                        // Stand rods
                        ctx.fillStyle = '#424242';
                        ctx.fillRect(screenX + 5, screenY + 4, 2, 6);
                        ctx.fillRect(screenX + 9, screenY + 4, 2, 6);
                        ctx.fillRect(screenX + 13, screenY + 4, 2, 6);
                        continue;
                    }
                    if (block === BlockType.SMITHING_TABLE) {
                        ctx.fillStyle = '#424242';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        // Table top
                        ctx.fillStyle = '#616161';
                        ctx.fillRect(screenX + 2, screenY + 2, 12, 12);
                        // Anvil-like detail
                        ctx.fillStyle = '#212121';
                        ctx.fillRect(screenX + 6, screenY + 4, 4, 8);
                        continue;
                    }
                    if (block === BlockType.LOOM) {
                        ctx.fillStyle = '#8d6e63';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        // Loom frame
                        ctx.fillStyle = '#5d4037';
                        ctx.fillRect(screenX + 2, screenY + 2, 12, 2);
                        ctx.fillRect(screenX + 2, screenY + 12, 12, 2);
                        ctx.fillRect(screenX + 2, screenY + 4, 2, 8);
                        ctx.fillRect(screenX + 12, screenY + 4, 2, 8);
                        continue;
                    }
                    if (block === BlockType.CARTOGRAPHY_TABLE) {
                        ctx.fillStyle = '#795548';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        // Table with map
                        ctx.fillStyle = '#6d4c41';
                        ctx.fillRect(screenX + 2, screenY + 10, 12, 4);
                        // Map on table
                        ctx.fillStyle = '#8d6e63';
                        ctx.fillRect(screenX + 4, screenY + 4, 8, 6);
                        ctx.fillStyle = '#4a148c';
                        ctx.fillRect(screenX + 5, screenY + 5, 2, 2);
                        ctx.fillRect(screenX + 9, screenY + 7, 2, 2);
                        continue;
                    }
                    if (block === BlockType.COBBLESTONE) {
                        ctx.fillStyle = '#616161';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        // Cobblestone texture
                        ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
                        ctx.fillRect(screenX + 2, screenY + 2, 4, 4);
                        ctx.fillRect(screenX + 10, screenY + 6, 4, 4);
                        ctx.fillRect(screenX + 6, screenY + 10, 4, 4);
                        continue;
                    }
                    if (block === BlockType.GLASS) {
                        ctx.fillStyle = 'rgba(179, 229, 252, 0.6)';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
                        ctx.lineWidth = 1;
                        ctx.strokeRect(screenX + 0.5, screenY + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
                        continue;
                    }
                    if (block === BlockType.ICE) {
                        ctx.fillStyle = '#e0f7fa';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, 2);
                        ctx.fillRect(screenX, screenY, 2, TILE_SIZE);
                        continue;
                    }
                    if (block === BlockType.SNOW) {
                        ctx.fillStyle = '#ffffff';
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        ctx.fillStyle = 'rgba(200, 200, 255, 0.2)';
                        ctx.fillRect(screenX + 2, screenY + 2, 4, 4);
                        ctx.fillRect(screenX + 10, screenY + 10, 2, 2);
                        continue;
                    }
                    
                    if (block === BlockType.OAK_LEAVES || block === BlockType.PINE_LEAVES || block === BlockType.BEECH_LEAVES) {
                        // Statische Blätter ohne Wind-Effekt
                        ctx.fillStyle = baseColor;
                        ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                        ctx.fillStyle = "rgba(255,255,255,0.1)";
                        ctx.beginPath();
                        ctx.arc(screenX + 4, screenY + 4, 4, 0, Math.PI*2);
                        ctx.fill();
                        ctx.beginPath();
                        ctx.arc(screenX + 10, screenY + 10, 3, 0, Math.PI*2);
                        ctx.fill();
                        continue;
                    }
                    
                    if (block === BlockType.OAK_LOG || block === BlockType.PINE_LOG || block === BlockType.BEECH_LOG) {
                         ctx.fillStyle = baseColor;
                         ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                         // Bark Texture
                         ctx.fillStyle = "rgba(0,0,0,0.3)";
                         ctx.fillRect(screenX + 4, screenY, 2, TILE_SIZE);
                         ctx.fillRect(screenX + 10, screenY, 2, TILE_SIZE);
                         continue;
                    }

                    // Get light level for this block
                    const lx = wx - lighting.startX;
                    const ly = wy - lighting.startY;
                    const lightIndex = ly * lighting.width + lx;
                    const lightLevel = (lightIndex >= 0 && lightIndex < lighting.lightMap.length) 
                        ? lighting.lightMap[lightIndex] 
                        : 1.0;
                    
                    // Use special block renderer if applicable
                    if (!drawSpecialBlock(ctx, block, screenX, screenY, wx, wy)) {
                        // Use improved detailed block renderer
                        drawDetailedBlockRenderer(ctx, world, block, screenX, screenY, wx, wy, baseColor, lightLevel);
                    }
                }
            }
        }

        // Determine visual tool for rendering
        let activeTool = player.inventory[player.selectedSlot];
        const isShiftHeld = keys.current['shift'];
        if (isShiftHeld) {
            const rect = canvas.getBoundingClientRect();
            const mouseScreenX = mouse.current.x - rect.left;
            const mouseScreenY = mouse.current.y - rect.top;
            const mouseWorldX = (mouseScreenX / zoom.current) + cameraX;
            const mouseWorldY = (mouseScreenY / zoom.current) + cameraY;
            const mTileX = Math.floor(mouseWorldX / TILE_SIZE);
            const mTileY = Math.floor(mouseWorldY / TILE_SIZE);

            const targetBlock = safeGetBlock(world, mTileX, mTileY) || BlockType.AIR;
            const hoveredMob = world.mobs.find(m => 
                Math.abs(m.x - mouseWorldX) < 16 && Math.abs(m.y - mouseWorldY) < 16
            );
            const autoTool = getAutoSelectedTool(player, targetBlock, !!hoveredMob);
            if (autoTool) activeTool = autoTool;
        }

        drawPlayer(ctx, player, cameraX, cameraY, activeTool, lastSwingTime.current);
        
        // Draw Fishing Progress
        if (player.isFishing && activeTool && activeTool.id === BlockType.FISHING_ROD) {
            const mouseWorldX = cameraX + mouse.current.x / zoom.current;
            const mouseWorldY = cameraY + mouse.current.y / zoom.current;
            const fishingX = Math.floor(mouseWorldX - cameraX);
            const fishingY = Math.floor(mouseWorldY - cameraY);
            
            // Progress bar above fishing spot
            ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
            ctx.fillRect(fishingX - 20, fishingY - 20, 40, 6);
            ctx.fillStyle = '#00ff00';
            ctx.fillRect(fishingX - 19, fishingY - 19, (player.fishingProgress * 38), 4);
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1;
            ctx.strokeRect(fishingX - 20, fishingY - 20, 40, 6);
        }
        
        drawParticles(ctx, cameraX, cameraY);
        
        // Draw Bosses
        // Performance: Use for-loop instead of forEach
        for (let i = 0; i < world.bosses.length; i++) {
            const boss = world.bosses[i];
            if (!boss) continue;
            
            // Frustum Culling: Skip bosses outside viewport
            if (!isInViewport(boss.x, boss.y, 32, 32, cameraX, cameraY, effectiveWidth, effectiveHeight)) {
                continue;
            }
            
            const bx = boss.x - cameraX;
            const by = boss.y - cameraY;
            
            if (boss.type === 'cave_guardian') {
                // Large stone golem
                ctx.fillStyle = '#616161';
                ctx.fillRect(bx, by, 32, 32);
                ctx.fillStyle = '#424242';
                ctx.fillRect(bx + 4, by + 4, 24, 24);
                ctx.fillStyle = '#ff0000';
                ctx.fillRect(bx + 10, by + 10, 4, 4);
                ctx.fillRect(bx + 18, by + 10, 4, 4);
            } else if (boss.type === 'forest_king') {
                // Large tree creature
                ctx.fillStyle = '#4e342e';
                ctx.fillRect(bx + 8, by, 16, 32);
                ctx.fillStyle = '#2e7d32';
                ctx.fillRect(bx, by - 8, 32, 16);
                ctx.fillStyle = '#ff0000';
                ctx.fillRect(bx + 12, by + 8, 2, 2);
                ctx.fillRect(bx + 18, by + 8, 2, 2);
            }
        }
        
        // Draw NPCs
        drawNPCs(ctx, world.npcs, cameraX, cameraY, canvas.width, canvas.height);
        
        // Draw Crops
        // Performance: Use for-loop instead of forEach
        for (let i = 0; i < world.crops.length; i++) {
            const crop = world.crops[i];
            if (!crop) continue;
            const cx = crop.x * TILE_SIZE - cameraX;
            const cy = crop.y * TILE_SIZE - cameraY;
            
            if (cx > -TILE_SIZE && cx < canvas.width + TILE_SIZE && cy > -TILE_SIZE && cy < canvas.height + TILE_SIZE) {
                const height = 4 + crop.growthStage * 3;
                const color = crop.type === BlockType.WHEAT ? '#fdd835' :
                             crop.type === BlockType.CARROT ? '#ff9800' :
                             '#f5f5dc';
                
                // Crop stem
                ctx.fillStyle = '#8bc34a';
                ctx.fillRect(cx + 6, cy + TILE_SIZE - height, 4, height);
                
                // Crop top
                if (crop.growthStage >= 2) {
                    ctx.fillStyle = color;
                    ctx.fillRect(cx + 4, cy + TILE_SIZE - height - 4, 8, 4);
                }
                if (crop.growthStage >= 3) {
                    // Fully grown - add more detail
                    ctx.fillRect(cx + 2, cy + TILE_SIZE - height - 6, 12, 6);
                }
            }
        }
        
        // Performance: Use for-loop instead of forEach
        for (let i = 0; i < world.mobs.length; i++) {
            const mob = world.mobs[i];
            if (!mob) continue;
            
            // Frustum Culling: Skip mobs outside viewport
            // Most mobs are 16x16, but some are larger (e.g., ghast, enderman)
            const mobWidth = mob.type === 'ghast' ? 20 : mob.type === 'enderman' ? 16 : 16;
            const mobHeight = mob.type === 'ghast' ? 20 : mob.type === 'enderman' ? 16 : 16;
            if (!isInViewport(mob.x, mob.y, mobWidth, mobHeight, cameraX, cameraY, effectiveWidth, effectiveHeight)) {
                continue;
            }
            
            const mx = mob.x - cameraX;
            const my = mob.y - cameraY;
            
            if (mob.type === 'rabbit') {
                const isJumping = mob.vy < 0;
                // Body
                ctx.fillStyle = '#eeeeee';
                ctx.fillRect(mx + 2, my + 6, 10, 8);
                // Head
                ctx.fillRect(mx + (mob.vx > 0 ? 8 : 0), my + 2, 6, 6);
                // Ears
                ctx.fillStyle = '#e0e0e0';
                if (isJumping) {
                    // Ears back
                    ctx.fillRect(mx + (mob.vx > 0 ? 4 : 8), my, 2, 4);
                    ctx.fillRect(mx + (mob.vx > 0 ? 6 : 6), my, 2, 4);
                } else {
                    // Ears up
                    ctx.fillRect(mx + (mob.vx > 0 ? 8 : 2), my - 2, 2, 4);
                    ctx.fillRect(mx + (mob.vx > 0 ? 10 : 4), my - 2, 2, 4);
                }
            } else if (mob.type === 'firefly') {
                const glow = Math.sin(Date.now() / 200) * 0.5 + 0.5;
                ctx.fillStyle = `rgba(200, 255, 100, ${glow})`;
                ctx.fillRect(mx, my, 4, 4);
            } else if (mob.type === 'bat') {
                const flap = Math.sin(Date.now() / 50);
                ctx.fillStyle = '#5d4037'; // body
                ctx.fillRect(mx, my, 8, 8);
                // Wings
                ctx.fillStyle = '#3e2723';
                if (flap > 0) {
                    ctx.fillRect(mx - 8, my - 4, 8, 4);
                    ctx.fillRect(mx + 8, my - 4, 8, 4);
                } else {
                    ctx.fillRect(mx - 8, my + 4, 8, 4);
                    ctx.fillRect(mx + 8, my + 4, 8, 4);
                }
            } else if (mob.type === 'crab') {
                ctx.fillStyle = '#757575'; // rock shell
                ctx.fillRect(mx, my + 4, 12, 8);
                ctx.fillStyle = '#ef5350'; // legs
                const walk = Math.sin(mob.x * 0.2);
                ctx.fillRect(mx - 2, my + 10 + walk*2, 2, 4);
                ctx.fillRect(mx + 12, my + 10 - walk*2, 2, 4);
            } else if (mob.type === 'snail') {
                ctx.fillStyle = '#ba68c8'; // shell
                ctx.fillRect(mx + 2, my, 8, 8);
                ctx.fillStyle = '#f3e5f5'; // body
                ctx.fillRect(mx, my + 8, 12, 4);
            } else if (mob.type === 'beetle') {
                ctx.fillStyle = '#ff5722'; // magma
                ctx.fillRect(mx, my + 4, 10, 6);
                ctx.fillStyle = '#ffeb3b'; 
                ctx.fillRect(mx + 2, my + 2, 2, 2); // eyes
            } else if (mob.type === 'wolf') {
                ctx.fillStyle = '#616161'; // gray body
                ctx.fillRect(mx + 2, my + 4, 10, 8);
                ctx.fillStyle = '#424242'; // darker head
                ctx.fillRect(mx + (mob.vx > 0 ? 8 : 0), my + 2, 6, 6);
                ctx.fillStyle = '#ff0000'; // eyes
                ctx.fillRect(mx + (mob.vx > 0 ? 10 : 2), my + 4, 1, 1);
                ctx.fillRect(mx + (mob.vx > 0 ? 12 : 4), my + 4, 1, 1);
            } else if (mob.type === 'spider') {
                ctx.fillStyle = '#424242'; // dark body
                ctx.fillRect(mx + 2, my + 4, 8, 6);
                // Legs
                ctx.fillStyle = '#212121';
                const legAngle = Math.sin(mob.x * 0.3) * 2;
                ctx.fillRect(mx - 2, my + 6, 2, 4);
                ctx.fillRect(mx + 12, my + 6, 2, 4);
                ctx.fillRect(mx - 1, my + 8, 2, 3);
                ctx.fillRect(mx + 11, my + 8, 2, 3);
                // Eyes
                ctx.fillStyle = '#ff0000';
                ctx.fillRect(mx + 3, my + 4, 1, 1);
                ctx.fillRect(mx + 6, my + 4, 1, 1);
            } else if (mob.type === 'skeleton') {
                ctx.fillStyle = '#f5f5f5'; // white bones
                ctx.fillRect(mx + 2, my + 2, 10, 12);
                ctx.fillStyle = '#424242'; // skull
                ctx.fillRect(mx + 4, my, 6, 6);
                ctx.fillStyle = '#000000'; // eye sockets
                ctx.fillRect(mx + 5, my + 2, 1, 1);
                ctx.fillRect(mx + 8, my + 2, 1, 1);
            } else if (mob.type === 'zombie') {
                ctx.fillStyle = '#4caf50'; // greenish body
                ctx.fillRect(mx + 2, my + 4, 10, 10);
                ctx.fillStyle = '#388e3c'; // darker head
                ctx.fillRect(mx + 3, my + 2, 8, 6);
                ctx.fillStyle = '#000000'; // eyes
                ctx.fillRect(mx + 5, my + 4, 1, 1);
                ctx.fillRect(mx + 8, my + 4, 1, 1);
            } else if (mob.type === 'creeper') {
                const explodeTimer = (mob as any).explodeTimer || 0;
                const charge = Math.min(1, explodeTimer / 120);
                ctx.fillStyle = charge > 0.5 ? '#ff0000' : '#4caf50'; // Red when charging
                ctx.fillRect(mx + 2, my + 2, 12, 14);
                ctx.fillStyle = '#000000';
                // Creeper face
                ctx.fillRect(mx + 4, my + 6, 2, 2);
                ctx.fillRect(mx + 10, my + 6, 2, 2);
                ctx.fillRect(mx + 6, my + 10, 4, 2);
            } else if (mob.type === 'slime') {
                const bounce = Math.sin(Date.now() / 200 + mob.x) * 2;
                ctx.fillStyle = '#4caf50';
                ctx.beginPath();
                ctx.ellipse(mx + 8, my + 12 + bounce, 8, 6, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#66bb6a';
                ctx.beginPath();
                ctx.ellipse(mx + 8, my + 10 + bounce, 6, 4, 0, 0, Math.PI * 2);
                ctx.fill();
                // Eyes
                ctx.fillStyle = '#000000';
                ctx.fillRect(mx + 4, my + 8 + bounce, 2, 2);
                ctx.fillRect(mx + 10, my + 8 + bounce, 2, 2);
            } else if (mob.type === 'enderman') {
                ctx.fillStyle = '#1a1a2e'; // Dark purple
                ctx.fillRect(mx + 2, my, 12, 16);
                ctx.fillStyle = '#4a148c';
                ctx.fillRect(mx + 2, my, 12, 4);
                // Glowing eyes
                ctx.fillStyle = '#ff00ff';
                ctx.fillRect(mx + 4, my + 4, 2, 2);
                ctx.fillRect(mx + 10, my + 4, 2, 2);
            } else if (mob.type === 'ghast') {
                // Large floating ghost
                ctx.fillStyle = '#f5f5f5';
                ctx.beginPath();
                ctx.arc(mx + 8, my + 8, 10, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#e0e0e0';
                ctx.beginPath();
                ctx.arc(mx + 8, my + 8, 8, 0, Math.PI * 2);
                ctx.fill();
                // Tentacles
                for (let i = 0; i < 4; i++) {
                    ctx.fillRect(mx + 4 + i * 3, my + 16, 2, 4);
                }
                // Sad face
                ctx.fillStyle = '#000000';
                ctx.fillRect(mx + 4, my + 6, 2, 2);
                ctx.fillRect(mx + 10, my + 6, 2, 2);
                ctx.beginPath();
                ctx.arc(mx + 8, my + 10, 3, 0, Math.PI);
                ctx.stroke();
            }
        }

        drawFloatingText(ctx, cameraX, cameraY);

        // 5. Lighting Overlay
        for (let ly = 0; ly < lighting.height; ly++) {
            for (let lx = 0; lx < lighting.width; lx++) {
                const index = ly * lighting.width + lx;
                const lightLevel = lighting.lightMap[index];
                const wx = (lighting.startX + lx) | 0;
                const wy = (lighting.startY + ly) | 0;
                
                const screenX = (wx * TILE_SIZE - cameraX) | 0;
                const screenY = (wy * TILE_SIZE - cameraY) | 0;
                
                if (screenX < -TILE_SIZE || screenX > effectiveWidth || screenY < -TILE_SIZE || screenY > effectiveHeight) continue;

                const darkness = 1.0 - lightLevel;
                
                if (lightLevel > 0.05) {
                    // Warmth Calculation: Orange tint based on light level
                    const warmthAlpha = Math.min(0.4, lightLevel * 0.3); 
                    ctx.fillStyle = `rgba(255, 140, 40, ${warmthAlpha})`;
                    ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                }

                if (darkness > 0.02) {
                    // Allow VERY faint visibility in pitch black (e.g. 0.99 opacity instead of 1.0)
                    // But actually, we want to hide unlit areas.
                    // Wait, previous request was to NOT have pitch black underground.
                    // Let's stick to 0.98 max opacity so you can vaguely see shapes if near surface,
                    // but deep down it should be dark.
                    // Actually, if lightLevel is 0, darkness is 1.
                    const finalOpacity = Math.min(darkness, 0.98); 
                    ctx.fillStyle = `rgba(0,0,0,${finalOpacity})`;
                    ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                }
            }
        }

        const canvasRect = canvas.getBoundingClientRect();
        const mouseWorldX = (mouse.current.x - canvasRect.left) / zoom.current + cameraX;
        const mouseWorldY = (mouse.current.y - canvasRect.top) / zoom.current + cameraY;
        const cursorTileX = Math.floor(mouseWorldX / TILE_SIZE);
        const cursorTileY = Math.floor(mouseWorldY / TILE_SIZE);

        if (cursorTileX >= 0 && cursorTileX < world.width && cursorTileY >= 0 && cursorTileY < world.height) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
            ctx.lineWidth = 1;
            ctx.strokeRect(
                Math.floor(cursorTileX * TILE_SIZE - cameraX), 
                Math.floor(cursorTileY * TILE_SIZE - cameraY), 
                TILE_SIZE, TILE_SIZE
            );
            
            if (isShiftHeld && activeTool.id !== BlockType.AIR) {
                ctx.fillStyle = 'rgba(255, 255, 0, 0.3)';
                ctx.fillRect(
                    Math.floor(cursorTileX * TILE_SIZE - cameraX), 
                    Math.floor(cursorTileY * TILE_SIZE - cameraY), 
                    TILE_SIZE, TILE_SIZE
                );
            }
        }
        
        ctx.restore();
        
        // Post-Processing: Shader-Effekte (nach ctx.restore(), auf Screen Space)
        // Conditional based on performance
        const usePostProcessing = settings.particlesEnabled && performanceMonitor.shouldUsePostProcessing();
        if (usePostProcessing) {
            // Initialisiere Shader-Pipeline falls nötig
            if (!shaderPipelineRef.current) {
                shaderPipelineRef.current = new ShaderPipeline(canvas.width, canvas.height);
            }
            
            // Resize falls nötig
            if (shaderPipelineRef.current.offscreenCanvas.width !== canvas.width || 
                shaderPipelineRef.current.offscreenCanvas.height !== canvas.height) {
                shaderPipelineRef.current.resize(canvas.width, canvas.height);
            }
            
            // Kopiere aktuellen Frame auf Offscreen-Canvas
            const offscreenCtx = shaderPipelineRef.current.begin();
            offscreenCtx.drawImage(canvas, 0, 0);
            
            // Wende Post-Processing an (Bloom, Color Grading, Vignette)
            shaderPipelineRef.current.end(ctx, world, true, true, true);
        } 

        // Render Confetti (Overlay, Screen Space)
        confettiRef.current.forEach(c => {
            ctx.fillStyle = c.color;
            ctx.fillRect(c.x, c.y, 4, 4);
        });

        drawMiniMap(ctx, canvas.width, player, world);
        drawFullMap(ctx, canvas.width, canvas.height, player, world);
        
        // Performance: Display FPS counter (top-right corner)
        if (settings.showFPS !== false) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
            ctx.fillRect(canvas.width - 100, 10, 90, 30);
            ctx.fillStyle = performanceMonitor.currentFPS >= 50 ? '#00ff00' : 
                           performanceMonitor.currentFPS >= 30 ? '#ffff00' : '#ff0000';
            ctx.font = '14px monospace';
            ctx.fillText(`FPS: ${performanceMonitor.currentFPS}`, canvas.width - 95, 30);
            ctx.fillStyle = '#ffffff';
            ctx.font = '10px monospace';
            ctx.fillText(`Blocks: ${performanceMonitor.blocksRendered}`, canvas.width - 95, 45);
        }
    } catch (e) {
        console.warn("Render loop error caught", e);
    }
  }, [showFullMap, settings, onQuestProgress]);

  const tick = useCallback(() => {
    update();
    draw();
    requestRef.current = requestAnimationFrame(tick);
  }, [update, draw]);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(tick);
    
    const initAudioHandler = () => {
        initAudio();
        startMusic();
        window.removeEventListener('click', initAudioHandler);
        window.removeEventListener('keydown', initAudioHandler);
    };
    window.addEventListener('click', initAudioHandler);
    window.addEventListener('keydown', initAudioHandler);
    
    const handleKeyDown = (e: KeyboardEvent) => {
        keys.current[e.key.toLowerCase()] = true;
        if(parseInt(e.key) >= 1 && parseInt(e.key) <= 9 && playerRef.current) {
            playerRef.current.selectedSlot = parseInt(e.key) - 1;
            onInventoryUpdate({...playerRef.current});
        }
    };
    const handleKeyUp = (e: KeyboardEvent) => keys.current[e.key.toLowerCase()] = false;
    
    const handleMouseMove = (e: MouseEvent) => {
        mouse.current.x = e.clientX;
        mouse.current.y = e.clientY;
        if (e.shiftKey !== keys.current['shift']) {
            keys.current['shift'] = e.shiftKey;
        }
        introAnimFinished.current = true;
    };
    const handleMouseDown = (e: MouseEvent) => {
        if (e.button === 0) mouse.current.leftDown = true;
        if (e.button === 2) mouse.current.rightDown = true;
        introAnimFinished.current = true;
    };
    const handleMouseUp = (e: MouseEvent) => {
        if (e.button === 0) mouse.current.leftDown = false;
        if (e.button === 2) mouse.current.rightDown = false;
    };
    const handleWheel = (e: WheelEvent) => {
        e.preventDefault();
        const delta = e.deltaY > 0 ? 0.9 : 1.1;
        let newZoom = zoom.current * delta;
        newZoom = Math.min(Math.max(newZoom, 0.4), 2.5); // Extended zoom
        zoom.current = newZoom;
        introAnimFinished.current = true;
    };
    const handleContextMenu = (e: MouseEvent) => e.preventDefault();

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
        if (requestRef.current) cancelAnimationFrame(requestRef.current);
        window.removeEventListener('click', initAudioHandler);
        window.removeEventListener('keydown', initAudioHandler);
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mousedown', handleMouseDown);
        window.removeEventListener('mouseup', handleMouseUp);
        window.removeEventListener('contextmenu', handleContextMenu);
        window.removeEventListener('wheel', handleWheel);
    };
  }, [tick, onInventoryUpdate]);

  return <canvas ref={canvasRef} className="block w-full h-full" />;
};