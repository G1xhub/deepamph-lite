// Game orchestration: fixed-timestep sim, camera & zoom, input, combat,
// furnaces, save/load, and the render pipeline wiring all systems together.

import * as THREE from 'three';
import { B, PlayerState, FurnaceState, Mob, Boss, BossType, Npc, Crop, GameStats } from './types';
import { World } from './world';
import { generateWorld, placeTree, mulberry32 } from './worldgen';
import { Lighting, dayFactor } from './lighting';
import { buildAtlas, Atlas } from './atlas';
import { ChunkManager } from './chunks';
import { Sky } from './sky';
import { SpriteBatch, Particles, MobSystem, BossSystem, NpcSystem, updatePlayer, lightTint, InputState } from './entities';
import { Interaction } from './interaction';
import { Minimap } from './minimap';
import { UI } from './ui';
import {
  ITEM_DEFS, MOB_STATS, LOOT_TABLES, XP_KILL_MOB, RECIPES, SKILL_INFO,
  TIME_PER_TICK, DAY_LENGTH, PLAYER_W, PLAYER_H, BASE_MINING_DELAY, isSolid, itemName,
  BOSS_STATS, NPC_DEFS, SPELLS, CROP_DEFS, FISH_TABLE,
  TUTORIAL_QUESTS, EXPLORATION_QUESTS, BOUNTY_QUESTS, ACHIEVEMENTS,
} from './constants';
import type { QuestDef } from './types';
import { saveGame, loadSave, worldFromSave, deleteSave, QuestSave } from './save';
import { buildVillages } from './worldgen';
import { initAudio, playSound, startMusic } from './sound';

const BASE_VIEW_H = 42;       // visible tiles (vertically) at zoom 1
const TICK_MS = 1000 / 60;

export class Game {
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.OrthographicCamera;
  private atlas!: Atlas;
  private world!: World;
  private lighting!: Lighting;
  private chunks!: ChunkManager;
  private sky!: Sky;
  private minimap!: Minimap;
  private batch!: SpriteBatch;
  private mobs = new MobSystem();
  private bossSys = new BossSystem();
  private npcSys = new NpcSystem();
  private crops: Crop[] = [];
  private projectiles: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
  private fishing: { timer: number; duration: number } | null = null;
  private bossAttackAt = 0;
  private npcInteractAt = 0;
  private questState: QuestSave = { progress: {}, done: [] };
  private achievements = new Set<string>();
  private stats: GameStats = { gathered: {}, crafted: 0, built: 0, kills: 0, bossesKilled: 0, biomes: [] };
  private biomeCheckAt = 0;
  private particles = new Particles();
  private interaction!: Interaction;
  private ui!: UI;
  private player!: PlayerState;
  private furnaces = new Map<string, FurnaceState>();
  private openFurnaceKey: string | null = null;

  private camX = 0; private camY = 0;
  private zoom = 1; private targetZoom = 1;
  private keys: Record<string, boolean> = {};
  private mouse = { x: 0, y: 0, left: false, right: false, inside: false };
  private acc = 0;
  private lastTime = 0;
  private frameCount = 0;
  private fps = 60;
  private fpsTime = 0;
  private uiRefresh = 0;
  private mapRefresh = 0;
  private dead = false;
  private running = false;
  private audioStarted = false;
  private natureRng = mulberry32(12345);

  // ------------------------------------------------------------------ init
  async init(onProgress: (f: number, label: string) => void): Promise<void> {
    onProgress(0.01, 'Painting textures…');
    await frame();
    this.atlas = buildAtlas();

    this.renderer = new THREE.WebGLRenderer({
      canvas: document.getElementById('game') as HTMLCanvasElement,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    // Treat every color as authored (sRGB in = sRGB out, no linear round-trip):
    // lighting math then matches the original Canvas-2D look exactly and
    // custom ShaderMaterials don't need per-material encoding chunks.
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);
    this.camera.position.z = 500;

    // world: load save if present, else generate
    let spawnX: number, spawnY: number;
    const save = loadSave();
    if (save) {
      onProgress(0.05, 'Loading saved world…');
      await frame();
      this.world = worldFromSave(save);
      this.player = save.player;
      if (this.player.mana === undefined) {
        this.player.mana = 50; this.player.maxMana = 50;
        this.player.spellIndex = 0; this.player.spellCooldown = 0;
      }
      this.npcSys.npcs = (save.npcs && save.npcs.length > 0) ? save.npcs : buildVillages(this.world, mulberry32(this.world.seed));
      this.crops = save.crops ?? [];
      this.questState = save.quests ?? { progress: {}, done: [] };
      this.achievements = new Set(save.achievements ?? []);
      this.stats = save.stats ?? { gathered: {}, crafted: 0, built: 0, kills: 0, bossesKilled: 0, biomes: [] };
      spawnX = this.player.x; spawnY = this.player.y;
      this.furnaces = new Map(Object.entries(save.furnaces || {}));
    } else {
      const res = await generateWorld(Date.now() % 2147483647, (f, l) => onProgress(0.05 + f * 0.55, l));
      this.world = res.world;
      spawnX = res.spawnX + 0.25;
      spawnY = res.spawnY;
      this.player = this.makePlayer(spawnX, spawnY);
      this.npcSys.npcs = res.npcs;
    }

    onProgress(0.65, 'Computing lighting…');
    await frame();
    this.lighting = new Lighting(this.world);
    this.lighting.computeInitial();

    onProgress(0.8, 'Building chunks…');
    await frame();
    this.chunks = new ChunkManager(this.scene, this.world, this.lighting, this.atlas);
    this.chunks.buildInitial(this.player.x, this.player.y);

    this.sky = new Sky(this.scene);
    this.minimap = new Minimap(this.world);
    this.batch = new SpriteBatch(this.scene, this.atlas);
    this.interaction = new Interaction(this.world, this.lighting, {
      onXp: (a) => this.addXp(a),
      onParticles: (x, y, c) => this.particles.burst(x, y, c),
      onFloatingText: (x, y, t, c) => this.floatTextAtWorld(x, y, t, c),
      onSound: (s) => playSound(s),
      onInventoryChanged: () => { this.uiRefresh = 1000; },
      onMobKilled: (m) => this.onMobKilled(m),
      onFurnaceOpen: (x, y) => this.openFurnace(x, y),
      onPlaced: (id, x, y) => this.onPlaced(id, x, y),
      onGathered: (id, n) => this.onGathered(id, n),
      onHoeUsed: (x, y) => this.hoeUsed(x, y),
      onSeedPlanted: (x, y, seed) => this.plantSeed(x, y, seed),
      onCropHarvested: (x, y) => this.harvestCrop(x, y),
    });

    this.mobs.populate(this.world, 110);
    this.player.spawnX = spawnX;
    this.player.spawnY = spawnY;

    this.ui = new UI(this.atlas, {
      canCraft: (r) => this.canCraft(r),
      onCraft: (r) => this.doCraft(r),
      onBuySkill: (s) => this.buySkill(s),
      onSlotClick: (i) => this.slotClick(i),
      onSelectSlot: (s) => { this.player.selectedSlot = s; this.uiRefresh = 1000; },
      onFurnaceInsert: (w) => this.furnaceInsert(w),
      onFurnaceTake: () => this.furnaceTake(),
      onSave: () => this.doSave(),
      onLoad: () => this.doLoad(),
      onNewWorld: () => { deleteSave(); location.reload(); },
      onRespawn: () => this.respawn(),
      getFurnace: () => (this.openFurnaceKey ? this.furnaces.get(this.openFurnaceKey) ?? null : null),
      getMinimap: () => this.minimap,
      getQuestData: () => this.questData(),
      onTrade: (npcIndex, tradeIndex) => this.doTrade(npcIndex, tradeIndex),
      getTradeNpc: () => {
        const idx = this.tradeNpcIndex;
        const npc = this.npcSys.npcs[idx];
        return npc ? { npc, index: idx } : null;
      },
      getBoss: () => {
        const b = this.bossSys.bosses[0];
        return b ? { name: BOSS_STATS[b.type].name, frac: b.life / b.maxLife } : null;
      },
      getSpell: () => SPELLS[this.player?.spellIndex ?? 0]?.name ?? '—',
    });

    this.bindInput();
    this.ui.toast('Hold LMB to mine · RMB to place blocks');
    window.addEventListener('resize', () => this.onResize());
    this.onResize();

    this.camX = this.player.x;
    this.camY = this.player.y;
    this.uiRefresh = 1000;
    onProgress(1, 'Ready');
  }

  private makePlayer(x: number, y: number): PlayerState {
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

  // ------------------------------------------------------------------ input
  private bindInput(): void {
    const canvas = this.renderer.domElement;

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      this.keys[k] = true;
      if (k === ' ') e.preventDefault();
      if (this.dead) return;
      switch (k) {
        case 'e': this.ui.toggleWindow('inventory'); break;
        case 'c': this.ui.toggleWindow('crafting'); break;
        case 'k': this.ui.toggleWindow('skills'); break;
        case 'm': this.ui.toggleWindow('map'); break;
        case 'q': this.ui.toggleWindow('quests'); break;
        case 'r': this.castSpell(); break;
        case 't':
          this.player.spellIndex = (this.player.spellIndex + 1) % SPELLS.length;
          this.ui.toast(`Spell: ${SPELLS[this.player.spellIndex].name}`);
          this.uiRefresh = 1000;
          break;
        case 'f': if (!this.ui.anyWindowOpen()) this.interaction.consume(this.player); break;
        case 'escape':
          if (this.ui.anyWindowOpen()) this.ui.closeWindows();
          else this.ui.showWindow('pause');
          break;
      }
      if (k >= '1' && k <= '9' && !this.ui.anyWindowOpen()) {
        this.player.selectedSlot = Number(k) - 1;
        this.uiRefresh = 1000;
      }
    });
    window.addEventListener('keyup', (e) => { this.keys[e.key.toLowerCase()] = false; });

    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
      this.mouse.inside = true;
    });
    canvas.addEventListener('mouseleave', () => { this.mouse.inside = false; this.mouse.left = this.mouse.right = false; });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.audioStarted) { initAudio(); startMusic(); this.audioStarted = true; }
      if (e.button === 0) this.mouse.left = true;
      if (e.button === 2) this.mouse.right = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.left = false;
      if (e.button === 2) this.mouse.right = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.targetZoom = Math.min(2.5, Math.max(0.3, this.targetZoom * (e.deltaY > 0 ? 0.88 : 1.14)));
    }, { passive: false });
  }

  private onResize(): void {
    // hidden tabs report a 0x0 viewport; clamp so aspect/camera never go NaN
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    this.renderer.setSize(w, h, false);
  }

  // ------------------------------------------------------------------ loop
  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    const step = (dt: number) => {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= TICK_MS && steps < 5) {
        this.tick();
        this.acc -= TICK_MS;
        steps++;
      }
      this.render(dt);
    };
    const loop = (t: number) => {
      if (!this.running) return;
      const dt = Math.min(100, t - this.lastTime);
      this.lastTime = t;
      step(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    // Watchdog: hidden/background tabs freeze rAF entirely. Drive the sim
    // from setTimeout at a reduced rate until rAF resumes, so furnaces keep
    // smelting and time keeps flowing while the tab is in the background.
    let watchdogFrames = -1;
    const watchdog = () => {
      if (!this.running) return;
      if (this.frames === watchdogFrames && this.lastTime > 0) {
        const now = performance.now();
        const dt = Math.min(100, now - this.lastTime);
        this.lastTime = now;
        step(dt);
      }
      watchdogFrames = this.frames;
      setTimeout(watchdog, 250);
    };
    setTimeout(watchdog, 600);
  }

  stop(): void {
    this.running = false;
  }

  // ------------------------------------------------------------------ tick
  private tick(): void {
    const p = this.player;
    const paused = this.ui.anyWindowOpen();

    if (!paused && !this.dead) {
      const input: InputState = {
        left: !!(this.keys['a'] || this.keys['arrowleft']),
        right: !!(this.keys['d'] || this.keys['arrowright']),
        jump: !!(this.keys['w'] || this.keys['arrowup'] || this.keys[' ']),
        shift: !!this.keys['shift'],
      };
      updatePlayer(p, this.world, input,
        () => playSound('jump'),
        () => playSound('step'));

      // interaction
      const wx = this.screenToWorldX(this.mouse.x);
      const wy = this.screenToWorldY(this.mouse.y);
      this.interaction.updateTarget(wx, wy);
      const now = performance.now();
      void wx; void wy;
      if (this.mouse.left) this.interaction.leftClick(p, { mobAt: (mx, my) => this.mobs.mobAt(mx, my, 0.35) }, now, TICK_MS);
      else { this.interaction.miningProgress = 0; this.interaction.miningX = -1; }
      if (this.mouse.right) this.interaction.rightClick(p, now);

      this.mobs.update(this.world, p, this.lighting, (dmg, kx, ky) => this.damagePlayer(dmg, kx, ky));
      this.bossSys.update(this.world, p, (dmg, kx, ky) => this.damagePlayer(dmg, kx, ky));
      this.npcSys.update(this.world, p);

      // player attacks a boss (like mob combat, 400 ms cooldown)
      if (this.mouse.left) {
        const wxA = this.screenToWorldX(this.mouse.x);
        const wyA = this.screenToWorldY(this.mouse.y);
        const boss = this.bossSys.bossAt(wxA, wyA);
        if (boss && now - this.bossAttackAt > 400) {
          this.bossAttackAt = now;
          const item = p.inventory[p.selectedSlot];
          const damage = (item ? ITEM_DEFS[item.id]?.damage ?? 1 : 1) + p.skills.strength * 2;
          boss.life -= damage;
          boss.hurtTimer = 150;
          this.floatTextAtWorld(boss.x + 1.5, boss.y, `-${damage}`, '#ff5252');
          this.particles.burst(boss.x + 1.5, boss.y + 1.5, '#ff5252');
          playSound('hit');
          if (boss.life <= 0) this.killBoss(boss);
        }
      }

      // npc interaction: RMB near an npc opens the trade window
      if (this.mouse.right && now - this.npcInteractAt > 500) {
        const wxN = this.screenToWorldX(this.mouse.x);
        const wyN = this.screenToWorldY(this.mouse.y);
        const npc = this.npcSys.npcNear(wxN, wyN, 2.4);
        if (npc) {
          this.npcInteractAt = now;
          this.tradeNpcIndex = this.npcSys.npcs.indexOf(npc);
          this.mouse.right = false;
          this.ui.showWindow('trade');
          playSound('build');
        }
      }
    } else if (!this.dead) {
      // still allow mobs to idle-animate but without damaging a menu-user
      this.mobs.update(this.world, p, this.lighting, () => undefined);
    }

    // world clock
    this.world.time += TIME_PER_TICK;
    if (this.world.time >= DAY_LENGTH) this.world.time = 0;

    // mana + spell cooldown
    if (p.mana < p.maxMana) p.mana = Math.min(p.maxMana, p.mana + 0.1);
    if (p.spellCooldown > 0) p.spellCooldown -= TICK_MS;
    this.uiRefresh = this.uiRefresh; // no-op keep

    // fishing
    this.updateFishing();

    // projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.x += pr.vx; pr.y += pr.vy;
      pr.life--;
      const tile = this.world.get(Math.floor(pr.x), Math.floor(pr.y));
      const hitMob = this.mobs.mobAt(pr.x, pr.y, 0.6);
      const hitBoss = this.bossSys.bossAt(pr.x, pr.y);
      if (hitMob && hitMob.hp > 0) {
        hitMob.hp -= 25; hitMob.hurtTimer = 150;
        this.floatTextAtWorld(hitMob.x, hitMob.y, '-25', '#ff9800');
        this.particles.burst(pr.x, pr.y, '#ff9800');
        pr.life = 0;
        if (hitMob.hp <= 0) this.onMobKilled(hitMob);
      } else if (hitBoss) {
        hitBoss.life -= 25; hitBoss.hurtTimer = 150;
        this.floatTextAtWorld(hitBoss.x + 1.5, hitBoss.y, '-25', '#ff9800');
        this.particles.burst(pr.x, pr.y, '#ff9800');
        pr.life = 0;
        if (hitBoss.life <= 0) this.killBoss(hitBoss);
      } else if (isSolid(tile) || pr.life <= 0) {
        if (isSolid(tile)) this.particles.burst(pr.x - pr.vx, pr.y - pr.vy, '#ff9800');
        pr.life = 0;
      }
      if (pr.life <= 0) this.projectiles.splice(i, 1);
    }

    // crop growth
    for (const c of this.crops) {
      if (c.stage < 3) {
        c.timer++;
        if (c.timer >= CROP_DEFS[c.type].growTicks) { c.timer = 0; c.stage++; }
      }
    }

    // biome tracking (surface walks)
    if (this.frameCount % 60 === 0 && p.y < this.world.h * 0.15 + 20) {
      const biome = this.biomeAt(p.x);
      if (biome && !this.stats.biomes.includes(biome)) {
        this.stats.biomes.push(biome);
        this.ui.toast(`Discovered: ${biome}`, 'gold');
        this.checkAchievements();
      }
    }

    // player timers
    if (p.invulnTimer > 0) p.invulnTimer -= TICK_MS;
    if (p.speedEffect > 0) p.speedEffect -= TICK_MS;
    if (p.lightEffect > 0) p.lightEffect -= TICK_MS;
    p.regenTimer += TICK_MS;
    if (!this.dead && p.regenTimer > 8000 && p.health < p.maxHealth) {
      p.health = Math.min(p.maxHealth, p.health + 1);
      p.regenTimer = 6500;
      this.uiRefresh = 1000;
    }

    this.particles.update();

    // furnaces
    for (const [, f] of this.furnaces) {
      tickFurnaceLocal(f);
    }

    // nature: saplings grow into trees
    if (!paused && this.frameCount % 3 === 0) {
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

    this.frameCount++;
  }

  // ------------------------------------------------------------------ render
  private render(dtMs: number): void {
    const p = this.player;

    // zoom smoothing + camera follow
    this.zoom += (this.targetZoom - this.zoom) * Math.min(1, dtMs / 120);
    this.camX += (p.x + PLAYER_W / 2 - this.camX) * Math.min(1, dtMs / 200);
    this.camY += (p.y + PLAYER_H / 2 - this.camY) * Math.min(1, dtMs / 200);

    const aspect = Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight);
    const viewH = BASE_VIEW_H / this.zoom;
    const viewW = viewH * aspect;

    const df = dayFactor(this.world.time);
    this.chunks.setDayFactor(df);
    this.chunks.setTime(performance.now() / 1000);
    this.chunks.update(p.x, p.y);
    this.sky.update(this.world.time, df, this.camX, viewW, viewH);

    // camera (flip y: world y grows down)
    const halfH = viewH / 2, halfW = viewW / 2;
    const cx = Math.max(halfW, Math.min(this.world.w - halfW, this.camX));
    const cy = Math.max(-6 + halfH, Math.min(this.world.h - halfH, this.camY));
    this.camera.left = cx - halfW;
    this.camera.right = cx + halfW;
    this.camera.top = -(cy - halfH);
    this.camera.bottom = -(cy + halfH);
    this.camera.updateProjectionMatrix();

    // sprites
    const white = this.atlas.uvFor(-1, 0);
    this.batch.begin();

    // selection & mining feedback
    if (this.interaction.inRange(p, this.interaction.targetX, this.interaction.targetY)) {
      const tb = this.interaction.targetBlock;
      if (tb > 0 && tb !== B.BEDROCK) {
        this.batch.push(this.interaction.targetX, this.interaction.targetY, 1, 1,
          white[0], white[1], white[2], white[3], 1, 1, 1, 0.22);
        if (this.interaction.miningProgress > 0) {
          const tool = p.inventory[p.selectedSlot];
          const toolPower = tool ? ITEM_DEFS[tool.id]?.toolPower ?? 0 : 0;
          const delay = Math.max(100, BASE_MINING_DELAY - p.skills.miningSpeed * 50 - toolPower * 2);
          const prog = Math.min(1, this.interaction.miningProgress / delay);
          // crack pattern: dark speckles that multiply with progress
          const tx = this.interaction.targetX, ty = this.interaction.targetY;
          const seed = ((tx * 73856093) ^ (ty * 19349663)) >>> 0;
          const cracks = Math.ceil(prog * 7);
          for (let i = 0; i < cracks; i++) {
            const h1 = ((seed ^ Math.imul(i + 1, 2654435761)) >>> 0) % 100 / 100;
            const h2 = ((seed ^ Math.imul(i + 1, 40503) + 13) >>> 0) % 100 / 100;
            this.batch.push(tx + 0.14 + h1 * 0.6, ty + 0.14 + h2 * 0.6, 0.13, 0.13,
              white[0], white[1], white[2], white[3], 0, 0, 0, 0.85);
          }
        }
      }
    }

    // mobs + npcs + bosses + crops
    const vx0 = cx - halfW - 4, vx1 = cx + halfW + 4;
    const vy0 = cy - halfH - 4, vy1 = cy + halfH + 4;
    this.mobs.render(this.batch, this.lighting, this.atlas, df, vx0, vy0, vx1, vy1);
    this.npcSys.render(this.batch, this.lighting, this.atlas, df, vx0, vy0, vx1, vy1);
    this.bossSys.render(this.batch, this.lighting, this.atlas, df, vx0, vy0, vx1, vy1);
    for (const c of this.crops) {
      if (c.x + 1 < vx0 || c.x > vx1 || c.y + 1 < vy0 || c.y > vy1) continue;
      const [u0, v0, u1, v1] = this.atlas.cropUV(c.type, c.stage);
      const sky = this.lighting.skyAt(c.x, c.y), blk = this.lighting.blockAt(c.x, c.y);
      const [r, g, b2] = lightTint(sky, blk, df);
      this.batch.push(c.x, c.y, 1, 1, u0, v0, u1, v1, r, g, b2, 1);
    }
    for (const pr of this.projectiles) {
      this.batch.push(pr.x - 0.2, pr.y - 0.2, 0.4, 0.4, white[0], white[1], white[2], white[3], 1, 0.55, 0.1, 0.95);
      this.batch.push(pr.x - 0.35, pr.y - 0.35, 0.7, 0.7, white[0], white[1], white[2], white[3], 1, 0.4, 0.05, 0.25);
    }

    // player
    if (!this.dead) {
      const cxT = Math.floor(p.x + PLAYER_W / 2), cyT = Math.floor(p.y + PLAYER_H / 2);
      const sky = this.lighting.skyAt(cxT, cyT);
      const blk = Math.max(this.lighting.blockAt(cxT, cyT), p.lightEffect > 0 ? 0.9 : 0);
      let [r, g, b] = lightTint(sky, blk, df);
      if (p.invulnTimer > 0 && Math.floor(performance.now() / 100) % 2 === 0) { r = 1.4; g = 0.5; b = 0.5; }
      const moving = Math.abs(p.vx) > 0.05 && p.grounded;
      const pframe = moving ? 1 + (Math.floor(performance.now() / 140) % 2) : 0;
      const uv = this.atlas.playerUVs[pframe];
      const bob = Math.abs(p.vx) > 0.05 && p.grounded ? Math.sin(performance.now() / 90) * 0.06 : 0;
      this.batch.push(p.x - 0.0, p.y + bob, PLAYER_W, PLAYER_H, uv[0], uv[1], uv[2], uv[3], r, g, b, 1, !p.facing);
      // held item in hand
      const heldItem = p.inventory[p.selectedSlot];
      if (heldItem) {
        const [hu0, hv0, hu1, hv1] = this.atlas.uvFor(heldItem.id, 0);
        const hx = p.facing ? p.x + 1.05 : p.x - 0.75;
        const hy = p.y + 1.3 + (this.mouse.left ? Math.sin(performance.now() / 70) * 0.15 : 0);
        this.batch.push(hx, hy, 0.7, 0.7, hu0, hv0, hu1, hv1, r, g, b, 1);
      }
      // glow when light potion active
      if (p.lightEffect > 0) {
        this.batch.push(p.x - 1.2, p.y - 0.7, PLAYER_W + 2.4, PLAYER_H + 1.4,
          white[0], white[1], white[2], white[3], 1, 0.95, 0.7, 0.12);
      }
    }

    this.particles.render(this.batch, white);
    this.batch.flush();

    this.renderer.render(this.scene, this.camera);

    // FPS counter
    this.frames++;
    this.fpsTime += dtMs;
    if (this.fpsTime >= 500) {
      this.fps = Math.round(this.frames * 1000 / this.fpsTime);
      this.frames = 0;
      this.fpsTime = 0;
    }

    // UI refresh (throttled)
    this.uiRefresh += dtMs;
    this.mapRefresh += dtMs;
    if (this.uiRefresh > 180) {
      this.uiRefresh = 0;
      const totalMin = Math.floor(this.world.time);
      const hh = Math.floor(totalMin / 60);
      const mm = totalMin % 60;
      const timeStr = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      this.ui.refreshPlayer(p, this.fps, timeStr);
      this.ui.drawMinimap(this.minimap, p.x + PLAYER_W / 2, p.y + PLAYER_H / 2, viewW);
    }
  }

  private frames = 0;

  // ------------------------------------------------- content: quests & achievements
  private tradeNpcIndex = 0;

  private activeQuests(): { def: QuestDef; progress: number; done: boolean }[] {
    const out: { def: QuestDef; progress: number; done: boolean }[] = [];
    for (const def of TUTORIAL_QUESTS) {
      const done = this.questState.done.includes(def.id);
      out.push({ def, progress: this.questState.progress[def.id] ?? 0, done });
    }
    for (const def of [...EXPLORATION_QUESTS, ...BOUNTY_QUESTS]) {
      const done = this.questState.done.includes(def.id);
      out.push({ def, progress: this.questState.progress[def.id] ?? 0, done });
    }
    return out;
  }

  private questData() {
    const quests = this.activeQuests();
    const achievements = ACHIEVEMENTS.map(def => ({ def, unlocked: this.achievements.has(def.id) }));
    return { quests, achievements, stats: this.stats };
  }

  private progressQuest(type: string, targetId: number | string | undefined, n: number): void {
    const all = [...TUTORIAL_QUESTS, ...EXPLORATION_QUESTS, ...BOUNTY_QUESTS];
    for (const def of all) {
      if (def.type !== type) continue;
      if (def.targetId !== undefined && def.targetId !== targetId) continue;
      if (this.questState.done.includes(def.id)) continue;
      // tutorial chain: only the first undone tutorial quest is active
      if (TUTORIAL_QUESTS.includes(def)) {
        const firstUndone = TUTORIAL_QUESTS.find(q => !this.questState.done.includes(q.id));
        if (firstUndone && firstUndone.id !== def.id) continue;
      }
      const pr = (this.questState.progress[def.id] ?? 0) + n;
      this.questState.progress[def.id] = pr;
      if (pr >= def.count) {
        this.questState.done.push(def.id);
        this.addXp(50);
        this.player.shards += def.shards;
        if (def.items) for (const it of def.items) addItemSafe(this.player.inventory, it.id, it.count);
        playSound('levelup');
        this.ui.toast(`Quest complete: ${def.title} (\u25c6${def.shards})`, 'gold');
        this.uiRefresh = 1000;
      } else {
        this.uiRefresh = 1000;
      }
    }
  }

  private checkAchievements(): void {
    const p = this.player;
    for (const def of ACHIEVEMENTS) {
      if (this.achievements.has(def.id)) continue;
      let ok = false;
      switch (def.type) {
        case 'gather': ok = (this.stats.gathered[def.targetId ?? 0] ?? 0) >= def.count; break;
        case 'craft': ok = this.stats.crafted >= def.count; break;
        case 'build': ok = this.stats.built >= def.count; break;
        case 'kill': ok = this.stats.kills >= def.count; break;
        case 'boss': ok = this.stats.bossesKilled >= def.count; break;
        case 'level': ok = p.level >= def.count; break;
        case 'biome': ok = this.stats.biomes.length >= def.count; break;
        case 'item': ok = countItemSafe(p.inventory, def.targetId ?? 0) >= def.count; break;
      }
      if (ok) {
        this.achievements.add(def.id);
        p.shards += def.shards;
        if (def.items) for (const it of def.items) addItemSafe(p.inventory, it.id, it.count);
        this.ui.toast(`Achievement: ${def.name} (\u25c6${def.shards})`, 'gold');
        playSound('levelup');
        this.uiRefresh = 1000;
      }
    }
  }

  private onGathered(id: number, n: number): void {
    this.stats.gathered[id] = (this.stats.gathered[id] ?? 0) + n;
    this.progressQuest('gather', id, n);
    this.checkAchievements();
  }

  private onPlaced(blockId: number, tx: number, ty: number): void {
    this.stats.built++;
    this.progressQuest('build', blockId, 1);
    this.checkAchievements();
    // boss summoning (original behavior)
    if (this.bossSys.bosses.length === 0) {
      if (blockId === B.CRYSTAL && ty > this.world.h * 0.6) {
        this.bossSys.spawn('cave_guardian', tx, ty - 1);
        this.ui.toast('BOSS: Cave Guardian has awakened!', 'red');
        playSound('death');
      } else if (blockId === B.GLOW_TULIP && ty < this.world.h * 0.3) {
        this.bossSys.spawn('forest_king', tx, ty - 1);
        this.ui.toast('BOSS: The Forest King has awakened!', 'red');
        playSound('death');
      }
    }
  }

  private killBoss(boss: Boss): void {
    this.bossSys.remove(boss);
    const stats = BOSS_STATS[boss.type];
    this.addXp(500);
    for (const l of stats.loot) {
      addItemSafe(this.player.inventory, l.id, l.count);
      this.floatTextAtWorld(boss.x + 1.5, boss.y, `+${l.count} ${itemName(l.id)}`, '#ffd700');
    }
    this.stats.bossesKilled++;
    this.progressQuest('boss', undefined, 1);
    this.checkAchievements();
    this.ui.toast(`${stats.name} defeated!`, 'gold');
    this.particles.burst(boss.x + 1.5, boss.y + 1.5, '#ffd700', 30, 0.6);
    this.uiRefresh = 1000;
  }

  // ------------------------------------------------- farming
  private hoeUsed(tx: number, ty: number): boolean {
    const t = this.world.getSafe(tx, ty);
    if (t !== B.GRASS && t !== B.DIRT) return false;
    this.world.set(tx, ty, B.FARMLAND);
    return true;
  }

  private plantSeed(tx: number, ty: number, seedId: number): boolean {
    if (this.world.getSafe(tx, ty) !== B.AIR) return false;
    if (this.world.getSafe(tx, ty + 1) !== B.FARMLAND) return false;
    if (this.crops.some(c => c.x === tx && c.y === ty)) return false;
    const type = seedId === B.WHEAT_SEEDS ? B.WHEAT : seedId === B.CARROT_SEEDS ? B.CARROT : B.POTATO;
    this.crops.push({ x: tx, y: ty, type, stage: 0, timer: 0 });
    return true;
  }

  private harvestCrop(tx: number, ty: number): boolean {
    const idx = this.crops.findIndex(c => c.x === tx && c.y === ty);
    if (idx < 0) return false;
    const c = this.crops[idx];
    if (c.stage < 3) return false;
    const def = CROP_DEFS[c.type];
    const yieldN = 1 + Math.floor(Math.random() * 2);
    addItemSafe(this.player.inventory, def.item, yieldN);
    addItemSafe(this.player.inventory, def.seeds, 1 + Math.floor(Math.random() * 2));
    this.crops.splice(idx, 1);
    this.floatTextAtWorld(tx + 0.5, ty, `+${yieldN} ${def.name}`, '#ffd700');
    this.onGathered(def.item, yieldN);
    return true;
  }

  // ------------------------------------------------- fishing
  private updateFishing(): void {
    if (this.ui.anyWindowOpen() || this.dead) { this.fishing = null; return; }
    const p = this.player;
    const rod = p.inventory[p.selectedSlot];
    const targetWater = this.interaction.targetBlock === B.WATER;
    const canFish = !!rod && rod.id === B.FISHING_ROD && targetWater;
    if (canFish && !this.fishing) {
      this.fishing = { timer: 0, duration: 180 + Math.floor(Math.random() * 120) };
    } else if (!canFish && this.fishing) {
      this.fishing = null;
    } else if (this.fishing) {
      this.fishing.timer++;
      if (this.fishing.timer >= this.fishing.duration) {
        const roll = Math.random();
        let acc = 0;
        for (const f of FISH_TABLE) {
          acc += f.chance;
          if (roll <= acc) {
            addItemSafe(p.inventory, f.id, 1);
            this.floatTextAtWorld(p.x + 0.75, p.y - 0.5, `Caught: ${f.name}`, '#7ec8ff');
            this.onGathered(f.id, 1);
            break;
          }
        }
        playSound('craft');
        this.fishing = null;
      }
    }
  }

  // ------------------------------------------------- spells
  private castSpell(): void {
    const p = this.player;
    if (this.dead || this.ui.anyWindowOpen()) return;
    if (p.spellCooldown > 0) return;
    const spell = SPELLS[p.spellIndex];
    if (p.mana < spell.mana) {
      this.ui.toast('Not enough mana', 'red');
      return;
    }
    p.mana -= spell.mana;
    p.spellCooldown = spell.cd;
    if (spell.id === 'heal') {
      p.health = Math.min(p.maxHealth, p.health + (spell.heal ?? 30));
      this.floatTextAtWorld(p.x + 0.75, p.y, `+${spell.heal} HP`, '#69f0ae');
      this.particles.burst(p.x, p.y, '#69f0ae', 14, 0.4);
      playSound('drink');
    } else if (spell.id === 'teleport') {
      const dir = p.facing ? 1 : -1;
      const startY = p.y;
      let bestX = p.x;
      for (let d = 2; d <= (spell.range ?? 10); d += 1) {
        const nx = p.x + dir * d;
        let free = true;
        for (let yy = 0; yy < 3 && free; yy++) {
          for (let xx = 0; xx < 2 && free; xx++) {
            if (isSolid(this.world.get(Math.floor(nx + xx), Math.floor(startY + yy)))) free = false;
          }
        }
        if (free) bestX = nx; else break;
      }
      this.particles.burst(p.x, p.y, '#b388ff', 16, 0.5);
      p.x = Math.max(0, Math.min(this.world.w - 1.5, bestX));
      this.particles.burst(p.x, p.y, '#b388ff', 16, 0.5);
      playSound('jump');
    } else {
      const px = p.x + 0.75, py = p.y + 1.4;
      const tx = this.screenToWorldX(this.mouse.x), ty = this.screenToWorldY(this.mouse.y);
      const dx = tx - px, dy = ty - py;
      const d = Math.hypot(dx, dy) || 1;
      const speed = 0.55;
      this.projectiles.push({
        x: px, y: py,
        vx: (dx / d) * speed, vy: (dy / d) * speed,
        life: Math.ceil((spell.range ?? 24) / speed),
      });
      playSound('jump');
    }
    this.uiRefresh = 1000;
  }

  // ------------------------------------------------- npc trade
  private doTrade(npcIndex: number, tradeIndex: number): void {
    const npc = this.npcSys.npcs[npcIndex];
    if (!npc) return;
    const trade = NPC_DEFS[npc.type].trades[tradeIndex];
    if (!trade) return;
    if (countItemSafe(this.player.inventory, trade.give.id) < trade.give.count) {
      this.ui.toast('Not enough items', 'red');
      return;
    }
    removeItemSafe(this.player.inventory, trade.give.id, trade.give.count);
    addItemSafe(this.player.inventory, trade.receive.id, trade.receive.count);
    playSound('craft');
    this.ui.toast(`Traded for ${itemName(trade.receive.id)}`, 'gold');
    this.uiRefresh = 1000;
  }

  private biomeAt(x: number): string | null {
    const r = x / this.world.w;
    if (r < 0.08) return 'Desert';
    if (r < 0.15) return 'Snow';
    if (r < 0.30) return 'Jungle';
    if (r < 0.40) return 'Ocean';
    if (r < 0.90) return 'Forest';
    if (r < 0.95) return 'Nether';
    return 'Forest';
  }

  // ------------------------------------------------------------------ combat & xp
  private onMobKilled(mob: Mob): void {
    this.mobs.remove(mob);
    this.addXp(XP_KILL_MOB);
    this.stats.kills++;
    this.progressQuest('kill', mob.type, 1);
    this.checkAchievements();
    const table = LOOT_TABLES[mob.type];
    if (table) {
      for (const entry of table) {
        if (Math.random() < entry.chance) {
          const amount = Math.floor(entry.min + Math.random() * (entry.max - entry.min + 1));
          if (amount > 0) {
            addToInvLocal(this.player.inventory, entry.itemId, amount);
            this.floatTextAtWorld(mob.x, mob.y, `+${amount} ${itemName(entry.itemId)}`, '#ffd700');
          }
        }
      }
    }
    this.uiRefresh = 1000;
  }

  damagePlayer(raw: number, kx: number, ky: number): void {
    const p = this.player;
    if (this.dead || p.invulnTimer > 0) return;
    let def = 0;
    for (const k of ['head', 'body', 'legs'] as const) {
      const it = p.equipment[k];
      if (it) def += ITEM_DEFS[it.id]?.defense ?? 0;
    }
    def += p.skills.defense * 0.5;
    const dmg = Math.max(1, Math.round(raw * (1 - Math.min(0.75, def * 0.04))));
    p.health -= dmg;
    p.invulnTimer = 800;
    p.regenTimer = 0;
    p.vx += kx; p.vy = ky;
    playSound('hurt');
    this.floatTextAtWorld(p.x + 0.75, p.y - 0.3, `-${dmg}`, '#ff5252');
    this.particles.burst(p.x, p.y + 1, '#ff5252');
    this.uiRefresh = 1000;
    if (p.health <= 0) {
      p.health = 0;
      this.dead = true;
      playSound('death');
      this.ui.showDeath();
    }
  }

  private respawn(): void {
    const p = this.player;
    p.health = p.maxHealth;
    p.x = p.spawnX; p.y = p.spawnY;
    p.vx = 0; p.vy = 0;
    p.invulnTimer = 2000;
    this.dead = false;
    this.ui.hideDeath();
    this.uiRefresh = 1000;
  }

  addXp(amount: number): void {
    const p = this.player;
    p.xp += amount;
    while (p.xp >= p.xpToNextLevel) {
      p.xp -= p.xpToNextLevel;
      p.level++;
      p.xpToNextLevel = Math.floor(p.xpToNextLevel * 1.2);
      p.maxHealth += 10;
      p.health = p.maxHealth;
      p.shards += 3;
      playSound('levelup');
      this.ui.toast(`Level ${p.level}! +10 Max HP, +3 shards`, 'gold');
      this.particles.burst(p.x - 1, p.y, '#ffd700', 24, 0.5);
      this.checkAchievements();
    }
    this.uiRefresh = 1000;
  }

  // ------------------------------------------------------------------ ui callbacks
  private canCraft(r: (typeof RECIPES)[number]): boolean {
    const p = this.player;
    if (r.requiresStation) {
      let found = false;
      const cx = Math.floor(p.x), cy = Math.floor(p.y);
      for (let y = cy - 5; y <= cy + 5 && !found; y++)
        for (let x = cx - 6; x <= cx + 6 && !found; x++)
          if (this.world.get(x, y) === r.requiresStation) found = true;
      if (!found) return false;
    }
    return r.ingredients.every(ing => countLocal(p.inventory, ing.id) >= ing.count);
  }

  private doCraft(r: (typeof RECIPES)[number]): void {
    if (!this.canCraft(r)) return;
    const p = this.player;
    for (const ing of r.ingredients) removeLocal(p.inventory, ing.id, ing.count);
    addToInvLocal(p.inventory, r.result.id, r.result.count);
    this.stats.crafted += r.result.count;
    this.progressQuest('craft', r.result.id, r.result.count);
    this.checkAchievements();
    playSound('craft');
    this.ui.toast(`Crafted ${itemName(r.result.id)} ×${r.result.count}`);
    this.uiRefresh = 1000;
  }

  private buySkill(key: string): void {
    const p = this.player as any;
    const info = SKILL_INFO[key];
    if (!info) return;
    const level = p.skills[key] ?? 0;
    if (level >= info.maxLevel) return;
    if (info.requires && !(p.skills[info.requires] > 0)) return;
    const cost = info.baseCost * (level + 1);
    if (p.shards < cost) return;
    p.shards -= cost;
    p.skills[key] = level + 1;
    playSound('craft');
    this.ui.toast(`${info.name} → Lv ${level + 1}`, 'gold');
    this.uiRefresh = 1000;
  }

  /** Inventory slot click: equip armor / move item between backpack and hotbar. */
  private slotClick(index: number): void {
    const p = this.player;
    if (index <= -4) {
      // unequip: -1 head, -2 body, -3 legs
      const slot = (['head', 'body', 'legs'] as const)[-1 - index];
      const it = p.equipment[slot];
      if (it) {
        p.equipment[slot] = null;
        addToInvLocal(p.inventory, it.id, it.count);
      }
    } else {
      const s = p.inventory[index];
      if (!s) return;
      const def = ITEM_DEFS[s.id];
      if (def?.armorSlot) {
        const old = p.equipment[def.armorSlot];
        p.equipment[def.armorSlot] = { id: s.id, count: 1 };
        p.inventory[index] = null;
        if (s.count > 1) addToInvLocal(p.inventory, s.id, s.count - 1);
        if (old) addToInvLocal(p.inventory, old.id, old.count);
        playSound('craft');
      } else if (index >= 9) {
        // move to first free hotbar slot (or swap with selected)
        const free = firstFree(p.inventory, 0, 9);
        if (free >= 0) {
          p.inventory[free] = s;
          p.inventory[index] = null;
          p.selectedSlot = free;
        } else {
          const tmp = p.inventory[p.selectedSlot];
          p.inventory[p.selectedSlot] = s;
          p.inventory[index] = tmp;
        }
      } else {
        p.selectedSlot = index;
      }
    }
    this.uiRefresh = 1000;
  }

  // ------------------------------------------------------------------ furnace
  private openFurnace(x: number, y: number): void {
    const key = `${x},${y}`;
    if (!this.furnaces.has(key)) this.furnaces.set(key, { input: null, fuel: null, output: null, progress: 0, fuelRemaining: 0, smeltTicks: 0 });
    this.openFurnaceKey = key;
    this.ui.showWindow('furnace');
  }

  private furnaceInsert(what: 'input' | 'fuel'): void {
    const f = this.openFurnaceKey ? this.furnaces.get(this.openFurnaceKey) : null;
    if (!f) return;
    const inv = this.player.inventory;
    if (what === 'input') {
      const i = inv.findIndex(s => s && smeltable(s.id));
      if (i >= 0) {
        const s = inv[i]!;
        if (f.input) addToInvLocal(inv, f.input.id, f.input.count);
        f.input = { id: s.id, count: s.count };
        inv[i] = null;
      }
    } else {
      const i = inv.findIndex(s => s && (s.id === B.COAL_ORE || s.id === B.CHARCOAL));
      if (i >= 0) {
        const s = inv[i]!;
        if (f.fuel) addToInvLocal(inv, f.fuel.id, f.fuel.count);
        f.fuel = { id: s.id, count: s.count };
        inv[i] = null;
      }
    }
    this.uiRefresh = 1000;
  }

  private furnaceTake(): void {
    const f = this.openFurnaceKey ? this.furnaces.get(this.openFurnaceKey) : null;
    if (!f || !f.output) return;
    addToInvLocal(this.player.inventory, f.output.id, f.output.count);
    f.output = null;
    playSound('craft');
    this.uiRefresh = 1000;
  }

  // ------------------------------------------------------------------ save/load
  private doSave(): void {
    const ok = saveGame(this.world, this.player, this.furnaces, {
      npcs: this.npcSys.npcs,
      crops: this.crops,
      quests: this.questState,
      achievements: [...this.achievements],
      stats: this.stats,
    });
    this.ui.toast(ok ? 'Game saved' : 'Save failed (storage full?)', ok ? 'gold' : 'red');
  }

  private async doLoad(): Promise<void> {
    const data = loadSave();
    if (!data) { this.ui.toast('No save found', 'red'); return; }
    this.stop();
    this.ui.closeWindows();
    this.world = worldFromSave(data);
    this.player = data.player;
    if (this.player.mana === undefined) {
      this.player.mana = 50; this.player.maxMana = 50;
      this.player.spellIndex = 0; this.player.spellCooldown = 0;
    }
    this.furnaces = new Map(Object.entries(data.furnaces || {}));
    this.npcSys.npcs = (data.npcs && data.npcs.length > 0) ? data.npcs : buildVillages(this.world, mulberry32(this.world.seed));
    this.crops = data.crops ?? [];
    this.questState = data.quests ?? { progress: {}, done: [] };
    this.achievements = new Set(data.achievements ?? []);
    this.stats = data.stats ?? { gathered: {}, crafted: 0, built: 0, kills: 0, bossesKilled: 0, biomes: [] };
    this.lighting = new Lighting(this.world);
    this.lighting.computeInitial();
    this.chunks.dispose();
    this.chunks = new ChunkManager(this.scene, this.world, this.lighting, this.atlas);
    this.chunks.buildInitial(this.player.x, this.player.y);
    this.minimap = new Minimap(this.world);
    this.mobs = new MobSystem();
    this.mobs.populate(this.world, 110);
    this.dead = false;
    this.ui.hideDeath();
    this.ui.toast('Game loaded', 'gold');
    this.uiRefresh = 1000;
    this.start();
  }

  // ------------------------------------------------------------------ helpers
  private screenToWorldX(sx: number): number {
    const vw = window.innerWidth;
    // hidden tabs collapse the viewport: pixel mouse coords are meaningless
    // then — aim at the player so no stray world target can be produced.
    if (vw <= 1) return this.player.x;
    const viewW = (this.camera.right - this.camera.left);
    return this.camera.left + (sx / vw) * viewW;
  }
  private screenToWorldY(sy: number): number {
    // three.js top > bottom; world y is the negation (y-down world)
    const vh = window.innerHeight;
    if (vh <= 1) return this.player.y;
    const viewH = (this.camera.top - this.camera.bottom);
    return -(this.camera.top - (sy / vh) * viewH);
  }

  private floatTextAtWorld(wx: number, wy: number, text: string, color: string): void {
    const vw = Math.max(1, window.innerWidth), vh = Math.max(1, window.innerHeight);
    const sx = ((wx - this.camera.left) / (this.camera.right - this.camera.left)) * vw;
    const sy = ((-(wy) - this.camera.bottom) / (this.camera.top - this.camera.bottom)) * vh;
    if (!Number.isFinite(sx) || !Number.isFinite(sy)) return;
    this.ui.floatText(sx, sy, text, color);
  }
}

// small local helpers (kept here to avoid circular imports with interaction)
import { addItem, countItem, removeItem, smeltRecipeFor, tickFurnace } from './interaction';
function addItemSafe(inv: PlayerState['inventory'], id: number, n: number): void { addItem(inv, id, n); }
function countItemSafe(inv: PlayerState['inventory'], id: number): number { return countItem(inv, id); }
function removeItemSafe(inv: PlayerState['inventory'], id: number, n: number): void { removeItem(inv, id, n); }
function addToInvLocal(inv: PlayerState['inventory'], id: number, n: number): void { addItem(inv, id, n); }
function countLocal(inv: PlayerState['inventory'], id: number): number { return countItem(inv, id); }
function removeLocal(inv: PlayerState['inventory'], id: number, n: number): void { removeItem(inv, id, n); }
function smeltable(id: number): boolean { return !!smeltRecipeFor(id); }
function tickFurnaceLocal(f: FurnaceState): void { tickFurnace(f, 1); }
function firstFree(inv: PlayerState['inventory'], a: number, b: number): number {
  for (let i = a; i < b; i++) if (!inv[i]) return i;
  return -1;
}

const yieldChannel = new MessageChannel();
function frame(): Promise<void> {
  // MessageChannel macrotasks are NOT throttled in hidden tabs (unlike
  // chained setTimeout), so worldgen/loading progresses reliably even when
  // the tab is in the background.
  return new Promise(r => {
    yieldChannel.port1.onmessage = () => r();
    yieldChannel.port2.postMessage(0);
  });
}
