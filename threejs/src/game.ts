// Game orchestration: fixed-timestep loop, camera & zoom (single, shared
// co-op and online follow modes), per-player input/interaction, combat,
// furnaces, save/load, the online netcode wiring and the render pipeline.
//
// World state is accessed through a WorldView: the local `Simulation` in
// single player / co-op, or the network mirror (arrays fed by server
// messages) in online mode. The authority split is Terraria-style:
//   server: tiles, time, mobs/bosses, crops, furnaces, action validation
//   client: own player physics, inventory/XP/skills/quests, loot rolls

import * as THREE from 'three';
import { B, PlayerState, FurnaceState, Mob, Boss, Npc, Crop, GameStats, MobType, BossType } from './types';
import { World } from './world';
import { generateWorld, mulberry32, buildVillages, biomeAtRatio } from './worldgen';
import { Lighting, dayFactor } from './lighting';
import { buildAtlas, Atlas } from './atlas';
import { ChunkManager } from './chunks';
import { Sky } from './sky';
import {
  SpriteBatch, Particles, renderMobs, renderBosses, renderNpcs, renderCrops, lightTint,
} from './entities';
import { updatePlayer, mobAt, bossAt, npcNear } from './sim/entities';
import type { MobProj } from './sim/entities';
import { Interaction } from './interaction';
import { Minimap } from './minimap';
import { UI } from './ui';
import { Simulation, WorldView, makePlayer } from './sim/simulation';
import { MouseKeyboardInput, KeyboardInput, InputSource, InputFrame, InputAction, IDLE_FRAME } from './input';
import { NetClient } from './net/client';
import type { ServerMsg, RemotePlayerInfo, PlayerNetState } from './net/protocol';
import { saveGame, loadSave, worldFromSave, deleteSave, QuestSave } from './save';
import { rleDecode } from './sim/rle';
import {
  ITEM_DEFS, LOOT_TABLES, RECIPES, SKILL_INFO,
  TIME_PER_TICK, DAY_LENGTH, PLAYER_W, PLAYER_H, BASE_MINING_DELAY, isSolid, itemName,
  BOSS_STATS, NPC_DEFS, SPELLS, CROP_DEFS, FISH_TABLE, REVEAL_RADIUS,
  TUTORIAL_QUESTS, EXPLORATION_QUESTS, BOUNTY_QUESTS, ACHIEVEMENTS, MOB_STATS,
} from './constants';
import type { QuestDef } from './types';
import { initAudio, playSound, startMusic } from './sound';
import { stashMenuError } from './menu';
import type { MenuChoice } from './menu';

const BASE_VIEW_H = 42;       // visible tiles (vertically) at zoom 1
const TICK_MS = 1000 / 60;
const COOP_MIN_ZOOM = 0.3;
const COOP_RESPAWN_TICKS = 180;   // 3 s
const SHAKE_MS = 220;            // camera shake after taking damage
const ZOOM_PULSE_MS = 260;       // zoom punch on level-up
const HIT_STOP_MS = 60;          // the simulation stands still for a moment on level-up
const XP_FLOAT_MIN = 10;         // XP gains this big show as a green number

export type GameMode = 'single' | 'coop' | 'online';

/** One human player on this machine (primary owns the UI windows). */
interface LocalPlayer {
  state: PlayerState;
  interaction: Interaction;
  input: InputSource;
  dead: boolean;
  deadTicks: number;
  fishing: { timer: number; duration: number } | null;
  frame: InputFrame;    // last polled input frame
  lastRevealX: number;  // fog of war: last tile the reveal circle centered on
  lastRevealY: number;
}

interface Projectile {
  x: number; y: number; vx: number; vy: number; life: number;
  dmg: number;              // from the SPELLS def (spell.dmg)
  owner: LocalPlayer;
}

/** A remote player as seen by this client (positions lerped for rendering). */
interface RemotePlayerClient {
  id: number;
  name: string;
  s: PlayerNetState;
  rx: number;
  ry: number;
}

export class Game {
  // ---- rendering ----
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.OrthographicCamera;
  private atlas!: Atlas;
  private chunks!: ChunkManager;
  private sky!: Sky;
  private minimap!: Minimap;
  private batch!: SpriteBatch;
  private particles = new Particles();
  private projectiles: Projectile[] = [];

  // ---- mode & world view ----
  private mode: GameMode = 'single';
  private view: WorldView | null = null;
  private sim: Simulation | null = null;

  // ---- online state ----
  private net: NetClient | null = null;
  private myId = -1;
  private netMobs: Mob[] = [];
  private netBosses: Boss[] = [];
  private netProjs: MobProj[] = [];
  private netNpcs: Npc[] = [];
  private netCrops: Crop[] = [];
  private netFurnaces = new Map<string, FurnaceState>();
  private netWorld: World | null = null;
  private netLighting: Lighting | null = null;
  private remotePlayers = new Map<number, RemotePlayerClient>();
  private mobLerp = new Map<number, { x: number; y: number }>();
  private bossLerp = new Map<number, { x: number; y: number }>();

  // ---- players ----
  private players: LocalPlayer[] = [];
  private get primary(): LocalPlayer { return this.players[0]; }

  // ---- UI-owned content ----
  private ui!: UI;
  private questState: QuestSave = { progress: {}, done: [] };
  private achievements = new Set<string>();
  private stats: GameStats = { gathered: {}, crafted: 0, built: 0, kills: 0, bossesKilled: 0, biomes: [] };
  private tradeNpcIndex = 0;
  private openFurnaceKey: string | null = null;
  private bossAttackAt = 0;
  private npcInteractAt = 0;

  // ---- camera & loop ----
  private camX = 0; private camY = 0;
  private zoom = 1; private userZoom = 1;
  private camLeft = 0; private camRight = 1; private camTop = 0; private camBottom = -1;
  private acc = 0;
  private lastTime = 0;
  private frameCount = 0;
  private fps = 60;
  private fpsTime = 0;
  private frames = 0;
  private uiRefresh = 0;
  private mapRefresh = 0;
  private running = false;
  private audioStarted = false;
  private disposed = false;

  // ---- screen feedback ----
  private hitStopMs = 0;
  private shakeUntil = 0;
  private shakeMag = 0;
  private zoomPulseUntil = 0;
  private lowHpBeep = 0;

  // WorldView plumbing — every consumer goes through these.
  private get world(): World { return this.view!.world; }
  private get lighting(): Lighting { return this.view!.lighting; }
  private get mobs(): Mob[] { return this.view!.mobs; }
  private get bosses(): Boss[] { return this.view!.bosses; }
  private get npcs(): Npc[] { return this.view!.npcs; }
  private get crops(): Crop[] { return this.view!.crops; }

  // ------------------------------------------------------------------ init
  async init(onProgress: (f: number, label: string) => void, config: MenuChoice): Promise<void> {
    this.mode = config.mode;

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

    // ---- world acquisition ----
    let world: World;
    let npcs: Npc[] = [];
    let playerStates: PlayerState[] = [];
    let savedCrops: Crop[] = [];
    let savedFurnaces: [string, FurnaceState][] = [];

    if (this.mode === 'online') {
      onProgress(0.05, 'Verbinde mit Server…');
      this.net = new NetClient();
      const welcome = await this.net.connect(
        config.address ?? '', config.name ?? 'Spieler',
        (f, l) => onProgress(0.05 + f * 0.4, l)
      );
      this.myId = welcome.playerId;
      onProgress(0.5, 'Welt wird dekodiert…');
      await frame();
      this.netWorld = new World();
      this.netWorld.seed = welcome.seed;
      this.netWorld.time = welcome.time;
      rleDecode(welcome.tiles, this.netWorld.tiles);
      rleDecode(welcome.walls, this.netWorld.walls);
      this.netWorld.computeAllColumns();
      world = this.netWorld;
      this.netNpcs = welcome.npcs;
      this.netCrops.length = 0;
      this.netCrops.push(...welcome.crops);
      for (const [k, f] of Object.entries(welcome.furnaces || {})) this.netFurnaces.set(k, f);
      npcs = this.netNpcs;
      playerStates = [makePlayer(welcome.spawn.x, welcome.spawn.y)];
      for (const rp of welcome.players) this.addRemotePlayer(rp);
      this.net.onClose = () => {
        if (this.disposed) return;
        stashMenuError('Verbindung zum Server verloren');
        location.reload();
      };
    } else {
      // "New Game" starts a fresh world even when a save exists
      const save = config.fresh ? null : loadSave();
      if (save) {
        onProgress(0.05, 'Loading saved world…');
        await frame();
        world = worldFromSave(save);
        const p0 = save.player;
        if (p0.mana === undefined) {
          p0.mana = 50; p0.maxMana = 50;
          p0.spellIndex = 0; p0.spellCooldown = 0;
        }
        npcs = (save.npcs && save.npcs.length > 0) ? save.npcs : buildVillages(world, mulberry32(world.seed));
        savedCrops = save.crops ?? [];
        savedFurnaces = Object.entries(save.furnaces || {});
        this.questState = save.quests ?? { progress: {}, done: [] };
        this.achievements = new Set(save.achievements ?? []);
        this.stats = save.stats ?? { gathered: {}, crafted: 0, built: 0, kills: 0, bossesKilled: 0, biomes: [] };
        p0.spawnX = p0.x; p0.spawnY = p0.y;
        playerStates = [p0];
      } else {
        const res = await generateWorld(Date.now() % 2147483647, (f, l) => onProgress(0.05 + f * 0.55, l));
        world = res.world;
        npcs = res.npcs;
        playerStates = [makePlayer(res.spawnX + 0.25, res.spawnY)];
      }
      // second co-op player spawns next to the first
      if (this.mode === 'coop') {
        const a = playerStates[0];
        playerStates.push(makePlayer(a.x + 2.5, a.y));
      }
    }

    onProgress(0.65, 'Computing lighting…');
    await frame();
    const lighting = new Lighting(world);
    lighting.computeInitial();
    // fog of war: everything daylight touches is explored (surface crust);
    // caves stay sealed → hidden until the player walks into them
    world.revealBySkyLight(lighting.sky);

    // ---- local players (interaction + input wiring) ----
    for (const ps of playerStates) {
      const lp: LocalPlayer = {
        state: ps, interaction: null!, input: null!,
        dead: false, deadTicks: 0, fishing: null, frame: IDLE_FRAME,
        lastRevealX: -1, lastRevealY: -1,
      };
      lp.interaction = new Interaction(world, lighting, this.interactionEvents(lp));
      lp.input = this.makeInputSource(this.players.length, lp);
      this.players.push(lp);
    }

    onProgress(0.8, 'Building chunks…');
    await frame();
    this.chunks = new ChunkManager(this.scene, world, lighting, this.atlas);
    this.chunks.buildInitial(this.primary.state.x, this.primary.state.y);

    this.sky = new Sky(this.scene);
    this.minimap = new Minimap(world);
    world.onReveal = (x, y) => this.minimap.updateTile(x, y);
    // block edits (mining/placing/tree growth) also refresh the maps
    world.recorder = (x, y) => this.minimap.updateTile(x, y);
    this.batch = new SpriteBatch(this.scene, this.atlas);

    // ---- world view: local simulation or network mirror ----
    if (this.mode === 'online') {
      this.netLighting = lighting;
      this.view = {
        world, lighting,
        mobs: this.netMobs, bosses: this.netBosses, npcs: this.netNpcs,
        crops: this.netCrops, furnaces: this.netFurnaces,
        mobProjs: this.netProjs,
      };
    } else {
      this.sim = new Simulation(world, lighting, npcs, {
        onPlayerHit: (ps, dmg, kx, ky) => {
          const lp = this.players.find(x => x.state === ps);
          if (lp) this.damagePlayer(lp, dmg, kx, ky);
        },
        onBossSummoned: () => { /* the HUD announces the boss (see UI.refreshPlayer) */ },
      });
      this.view = this.sim;
      for (const lp of this.players) this.sim.addPlayer(lp.state);
      this.sim.populate(110);
      // restore crops + furnaces from the save into the fresh simulation
      this.sim.crops.push(...savedCrops);
      for (const [k, f] of savedFurnaces) this.sim.furnaces.set(k, f);
    }

    this.ui = new UI(this.atlas, {
      canCraft: (r) => this.canCraft(r),
      onCraft: (r) => this.doCraft(r),
      onBuySkill: (s) => this.buySkill(s),
      onSlotClick: (i) => this.slotClick(i),
      onSelectSlot: (s) => { this.primary.state.selectedSlot = s; this.uiRefresh = 1000; },
      onFurnaceInsert: (w) => this.furnaceInsert(w),
      onFurnaceTake: () => this.furnaceTake(),
      onSave: () => this.doSave(),
      onLoad: () => this.doLoad(),
      onNewWorld: () => { deleteSave(); location.reload(); },
      onRespawn: () => this.respawnPlayer(this.primary),
      getFurnace: () => (this.openFurnaceKey ? this.view!.furnaces.get(this.openFurnaceKey) ?? null : null),
      getMinimap: () => this.minimap,
      getQuestData: () => this.questData(),
      onTrade: (npcIndex, tradeIndex) => this.doTrade(npcIndex, tradeIndex),
      getTradeNpc: () => {
        const idx = this.tradeNpcIndex;
        const npc = this.npcs[idx];
        return npc ? { npc, index: idx } : null;
      },
      getBoss: () => {
        const b = this.bosses[0];
        return b ? { name: BOSS_STATS[b.type].name, frac: b.life / b.maxLife } : null;
      },
      getSpell: () => SPELLS[this.primary.state.spellIndex]?.name ?? '—',
      canSave: () => this.mode === 'single',
    });

    this.bindInput();
    this.ui.toast(
      this.mode === 'coop'
        ? 'Lokal Co-op · P1: WASD+Maus · P2: Pfeile + IJKL + U/O'
        : this.mode === 'online'
          ? 'Online · Verbunden!'
          : 'Hold LMB to mine · RMB to place blocks'
    );
    window.addEventListener('resize', () => this.onResize());
    this.onResize();

    // camera & leash rect start covering the whole world
    this.camX = this.primary.state.x;
    this.camY = this.primary.state.y;
    this.camLeft = 0;
    this.camRight = world.w;
    this.camTop = 0;
    this.camBottom = -world.h;

    this.uiRefresh = 1000;
    onProgress(1, 'Ready');
  }

  private makeInputSource(index: number, lp: LocalPlayer): InputSource {
    if (index === 0) {
      return new MouseKeyboardInput(
        (sx, sy) => ({ x: this.screenToWorldX(sx), y: this.screenToWorldY(sy) }),
        this.mode !== 'coop'   // single/online keep arrows as P1 aliases
      );
    }
    return new KeyboardInput(() => ({ x: lp.state.x, y: lp.state.y }));
  }

  /** Per-player Interaction event bundle (closures capture the acting player). */
  private interactionEvents(lp: LocalPlayer) {
    return {
      onXp: (a: number) => this.addXp(lp, a),
      onParticles: (x: number, y: number, c: string) => this.particles.burst(x, y, c),
      onFloatingText: (x: number, y: number, t: string, c: string, big?: boolean) => this.floatTextAtWorld(x, y, t, c, big),
      onSparkle: (x: number, y: number) => this.particles.sparks(x, y, '#ffd700', 14),
      onSound: (s: string) => playSound(s),
      onInventoryChanged: () => { this.uiRefresh = 1000; },
      onMobKilled: (m: Mob) => this.onMobKilled(lp, m),
      onFurnaceOpen: (x: number, y: number) => {
        // windows are primary-owned; P2 can mine/fight/build but not open UI
        if (lp === this.primary) this.openFurnace(x, y);
      },
      onPlaced: (id: number, x: number, y: number) => this.onPlaced(lp, id, x, y),
      onGathered: (id: number, n: number) => this.onGathered(lp, id, n),
      onHoeUsed: (x: number, y: number) => this.hoeUsed(x, y),
      onSeedPlanted: (x: number, y: number, seed: number) => this.plantSeed(lp, x, y, seed),
      onCropHarvested: (x: number, y: number) => this.harvestCrop(lp, x, y),
      onBlockBroken: (x: number, y: number) => { this.net?.send({ t: 'break', x, y }); },
      onDoorToggled: (x: number, y: number) => { this.net?.send({ t: 'toggleDoor', x, y }); },
    };
  }

  // ------------------------------------------------------------------ input
  private bindInput(): void {
    const canvas = this.renderer.domElement;

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (k === ' ') e.preventDefault();
      if (!this.audioStarted) { initAudio(); startMusic(); this.audioStarted = true; }
      if (this.primary.dead) return;
      const p = this.primary.state;
      switch (k) {
        case 'e': this.ui.toggleWindow('inventory'); break;
        case 'c': this.ui.toggleWindow('crafting'); break;
        case 'k': this.ui.toggleWindow('skills'); break;
        case 'm': this.ui.toggleWindow('map'); break;
        case 'q': this.ui.toggleWindow('quests'); break;
        case 'r': this.castSpell(this.primary); break;
        case 't':
          p.spellIndex = (p.spellIndex + 1) % SPELLS.length;
          this.ui.toast(`Spell: ${SPELLS[p.spellIndex].name}`);
          this.uiRefresh = 1000;
          break;
        case 'f': if (!this.ui.anyWindowOpen()) this.primary.interaction.consume(p); break;
        case 'escape':
          if (this.ui.anyWindowOpen()) this.ui.closeWindows();
          else this.ui.showWindow('pause');
          break;
      }
      if (k >= '1' && k <= '9' && !this.ui.anyWindowOpen()) {
        p.selectedSlot = Number(k) - 1;
        this.uiRefresh = 1000;
      }
    });

    canvas.addEventListener('mousedown', () => {
      if (!this.audioStarted) { initAudio(); startMusic(); this.audioStarted = true; }
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.userZoom = Math.min(2.5, Math.max(0.3, this.userZoom * (e.deltaY > 0 ? 0.88 : 1.14)));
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
    // from setTimeout at a reduced rate until rAF resumes, so time keeps
    // flowing while the tab is in the background.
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

  dispose(): void {
    this.disposed = true;
    this.stop();
    this.net?.close();
  }

  // ------------------------------------------------------------------ tick
  private tick(): void {
    // hit-stop: the simulation stands still for a few ticks (level-up punch)
    if (this.hitStopMs > 0) { this.hitStopMs -= TICK_MS; return; }
    const now = performance.now();
    const uiOpen = this.ui.anyWindowOpen();
    // only single player pauses the sim while a menu is open; co-op and
    // online sessions always run (the window owner just stops receiving input)
    const paused = this.mode === 'single' && uiOpen;

    // 1) network: ordered application of queued server messages
    if (this.mode === 'online') this.applyNetMessages();

    // 2) local players: input → physics → interaction → timers
    for (const lp of this.players) {
      lp.input.update(TICK_MS);
      const isPrimary = lp === this.primary;
      const blocked = (uiOpen && isPrimary) || lp.dead;
      lp.frame = blocked ? IDLE_FRAME : lp.input.frame();

      if (!blocked) {
        updatePlayer(lp.state, this.world, lp.frame.input,
          () => playSound('jump'),
          () => playSound('step'));
        if (this.mode === 'coop') this.leash(lp.state);

        // fog of war: reveal around the player whenever their tile changes
        const rcx = Math.floor(lp.state.x + PLAYER_W / 2);
        const rcy = Math.floor(lp.state.y + PLAYER_H / 2);
        if (rcx !== lp.lastRevealX || rcy !== lp.lastRevealY) {
          lp.lastRevealX = rcx; lp.lastRevealY = rcy;
          this.world.reveal(rcx, rcy, REVEAL_RADIUS);
        }

        lp.interaction.updateTarget(lp.frame.cursor.x, lp.frame.cursor.y);
        if (lp.frame.mine) {
          lp.interaction.leftClick(lp.state, { mobAt: (x, y) => mobAt(this.mobs, x, y, 0.35) }, now, TICK_MS);
        } else {
          lp.interaction.miningProgress = 0;
          lp.interaction.miningX = -1;
        }
        if (lp.frame.place) lp.interaction.rightClick(lp.state, now);
        for (const a of lp.input.drainActions()) this.handleAction(lp, a);
      } else {
        lp.input.drainActions();   // discard buffered presses while blocked
      }

      // per-player timers
      const p = lp.state;
      if (p.invulnTimer > 0) p.invulnTimer -= TICK_MS;
      if (p.speedEffect > 0) p.speedEffect -= TICK_MS;
      if (p.lightEffect > 0) p.lightEffect -= TICK_MS;
      p.regenTimer += TICK_MS;
      if (!lp.dead && p.regenTimer > 8000 && p.health < p.maxHealth) {
        p.health = Math.min(p.maxHealth, p.health + 1);
        p.regenTimer = 6500;
        this.uiRefresh = 1000;
      }
      // low health: a heartbeat under the blinking HP bar (primary player only)
      if (lp === this.primary) {
        if (!lp.dead && p.health > 0 && p.health / p.maxHealth < 0.25) {
          this.lowHpBeep -= TICK_MS;
          if (this.lowHpBeep <= 0) { this.lowHpBeep = 900; playSound('heartbeat'); }
        } else {
          this.lowHpBeep = 0;
        }
      }
      if (p.mana < p.maxMana) p.mana = Math.min(p.maxMana, p.mana + 0.1);
      if (p.spellCooldown > 0) p.spellCooldown -= TICK_MS;

      this.updateFishing(lp);

      // co-op auto-respawn
      if (lp.dead && this.mode === 'coop') {
        lp.deadTicks++;
        if (lp.deadTicks >= COOP_RESPAWN_TICKS) this.respawnPlayer(lp);
      }
    }

    // 3) primary cursor extras: boss attack + NPC trade (mouse-driven)
    const pr = this.primary;
    if (!uiOpen && !pr.dead) {
      const wx = pr.frame.cursor.x, wy = pr.frame.cursor.y;
      if (pr.frame.mine) {
        const boss = bossAt(this.bosses, wx, wy);
        if (boss && now - this.bossAttackAt > 400) {
          this.bossAttackAt = now;
          this.attackBoss(pr, boss);
        }
      }
      if (pr.frame.place && now - this.npcInteractAt > 500) {
        const npc = npcNear(this.npcs, wx, wy, 2.4);
        if (npc) {
          this.npcInteractAt = now;
          this.tradeNpcIndex = this.npcs.indexOf(npc);
          this.ui.showWindow('trade');
          playSound('build');
        }
      }
    }

    // 4) authoritative tick: local sim or mirror lerp + state broadcast
    if (this.mode === 'online') {
      this.lerpNetEntities();
      const p = pr.state;
      this.net!.sendState({
        x: p.x, y: p.y, vx: p.vx, vy: p.vy,
        facing: p.facing, grounded: p.grounded,
        hp: p.health, maxHp: p.maxHealth, level: p.level,
        heldId: p.inventory[p.selectedSlot]?.id ?? 0,
        dead: pr.dead,
      }, now);
    } else {
      this.sim!.tick(paused);
    }

    // 5) projectiles (locally simulated; damage reported to the server)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pj = this.projectiles[i];
      pj.x += pj.vx; pj.y += pj.vy;
      pj.life--;
      const tile = this.world.get(Math.floor(pj.x), Math.floor(pj.y));
      const hitMob = mobAt(this.mobs, pj.x, pj.y, 0.6);
      const hitBoss = bossAt(this.bosses, pj.x, pj.y);
      if (hitMob && hitMob.hp > 0) {
        hitMob.hp -= pj.dmg; hitMob.hurtTimer = 150;
        this.floatTextAtWorld(hitMob.x, hitMob.y, `-${pj.dmg}`, '#ff9800');
        this.particles.burst(pj.x, pj.y, '#ff9800');
        pj.life = 0;
        this.net?.send({ t: 'attack', mobId: hitMob.id, dmg: pj.dmg });
        if (hitMob.hp <= 0) this.onMobKilled(pj.owner, hitMob);
      } else if (hitBoss) {
        hitBoss.life -= pj.dmg; hitBoss.hurtTimer = 150;
        this.floatTextAtWorld(hitBoss.x + (BOSS_STATS[hitBoss.type].size ?? 3) / 2, hitBoss.y, `-${pj.dmg}`, '#ff9800');
        this.particles.burst(pj.x, pj.y, '#ff9800');
        pj.life = 0;
        this.net?.send({ t: 'attackBoss', bossId: hitBoss.id, dmg: pj.dmg });
        if (hitBoss.life <= 0) this.killBoss(pj.owner, hitBoss);
      } else if (isSolid(tile) || pj.life <= 0) {
        if (isSolid(tile)) this.particles.burst(pj.x - pj.vx, pj.y - pj.vy, '#ff9800');
        pj.life = 0;
      }
      if (pj.life <= 0) this.projectiles.splice(i, 1);
    }

    // 6) biome tracking (client-side progression, primary player)
    const p = pr.state;
    if (this.frameCount % 60 === 0 && p.y < this.world.h * 0.15 + 20) {
      const biome = this.biomeAt(p.x);
      if (biome && !this.stats.biomes.includes(biome)) {
        this.stats.biomes.push(biome);
        this.ui.toast(`Discovered: ${biome}`, 'gold');
        this.checkAchievements(pr);
      }
    }

    // 7) fog of war grows on the minimap/fullscreen map via world.onReveal
    // (incremental updateTile — no periodic full rebuild, it hitched in tests)

    this.particles.update();
    this.frameCount++;
  }

  /** Keep both co-op players on the shared screen (Terraria-style leash). */
  private leash(p: PlayerState): void {
    const margin = 3;
    const wl = this.camLeft + margin, wr = this.camRight - margin;
    const wt = -this.camTop + margin, wb = -this.camBottom - margin;
    if (p.x < wl) p.x = wl;
    if (p.x > wr - PLAYER_W) p.x = wr - PLAYER_W;
    if (p.y < wt) p.y = wt;
    if (p.y > wb - PLAYER_H) p.y = wb - PLAYER_H;
  }

  private handleAction(lp: LocalPlayer, a: InputAction): void {
    switch (a.type) {
      case 'selectSlot':
        lp.state.selectedSlot = a.slot;
        this.uiRefresh = 1000;
        break;
      case 'consume':
        lp.interaction.consume(lp.state);
        break;
      case 'cast':
        this.castSpell(lp);
        break;
      case 'cycleSpell': {
        lp.state.spellIndex = (lp.state.spellIndex + 1) % SPELLS.length;
        if (lp === this.primary) this.ui.toast(`Spell: ${SPELLS[lp.state.spellIndex].name}`);
        this.uiRefresh = 1000;
        break;
      }
    }
  }

  // ------------------------------------------------------------------ render
  private render(dtMs: number): void {
    const p = this.primary.state;
    const aspect = Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight);

    // zoom smoothing + camera follow (shared-screen fit in co-op)
    const nowMs = performance.now();
    let targetZoom = this.userZoom;
    if (nowMs < this.zoomPulseUntil) targetZoom *= 1 + 0.035 * (1 - (this.zoomPulseUntil - nowMs) / ZOOM_PULSE_MS);
    let camTargetX = p.x + PLAYER_W / 2;
    let camTargetY = p.y + PLAYER_H / 2;
    if (this.mode === 'coop' && this.players.length > 1) {
      const a = this.players[0].state;
      const b = this.players[1].state;
      const ax = a.x + PLAYER_W / 2, ay = a.y + PLAYER_H / 2;
      const bx = b.x + PLAYER_W / 2, by = b.y + PLAYER_H / 2;
      camTargetX = (ax + bx) / 2;
      camTargetY = (ay + by) / 2;
      const spanX = Math.abs(ax - bx) + 26;
      const spanY = Math.abs(ay - by) + 20;
      const fit = Math.min((BASE_VIEW_H * aspect) / spanX, BASE_VIEW_H / spanY);
      targetZoom = Math.max(COOP_MIN_ZOOM, Math.min(this.userZoom, fit));
    }
    this.zoom += (targetZoom - this.zoom) * Math.min(1, dtMs / 120);
    this.camX += (camTargetX - this.camX) * Math.min(1, dtMs / 200);
    this.camY += (camTargetY - this.camY) * Math.min(1, dtMs / 200);

    const viewH = BASE_VIEW_H / this.zoom;
    const viewW = viewH * aspect;

    const df = dayFactor(this.world.time);
    this.chunks.setDayFactor(df);
    this.chunks.setTime(performance.now() / 1000);
    this.chunks.update(p.x, p.y);
    this.sky.update(this.world.time, df, this.camX, viewW, viewH);

    // camera (flip y: world y grows down)
    const halfH = viewH / 2, halfW = viewW / 2;
    const shake = this.shakeOffset(nowMs);
    const cx = Math.max(halfW, Math.min(this.world.w - halfW, this.camX)) + shake;
    const cy = Math.max(-6 + halfH, Math.min(this.world.h - halfH, this.camY)) + shake * 0.6;
    this.camera.left = cx - halfW;
    this.camera.right = cx + halfW;
    this.camera.top = -(cy - halfH);
    this.camera.bottom = -(cy + halfH);
    this.camera.updateProjectionMatrix();
    this.camLeft = this.camera.left;
    this.camRight = this.camera.right;
    this.camTop = this.camera.top;
    this.camBottom = this.camera.bottom;

    // sprites
    const white = this.atlas.uvFor(-1, 0);
    this.batch.begin();

    // selection & mining feedback (primary)
    const inter = this.primary.interaction;
    if (!this.primary.dead && inter.inRange(p, inter.targetX, inter.targetY)) {
      const tb = inter.targetBlock;
      if (tb > 0 && tb !== B.BEDROCK) {
        this.batch.push(inter.targetX, inter.targetY, 1, 1,
          white[0], white[1], white[2], white[3], 1, 1, 1, 0.22);
        if (inter.miningProgress > 0) {
          const tool = p.inventory[p.selectedSlot];
          const toolPower = tool ? ITEM_DEFS[tool.id]?.toolPower ?? 0 : 0;
          const delay = Math.max(100, BASE_MINING_DELAY - p.skills.miningSpeed * 50 - toolPower * 2);
          const prog = Math.min(1, inter.miningProgress / delay);
          // crack pattern: dark speckles that multiply with progress
          const tx = inter.targetX, ty = inter.targetY;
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

    // mobs + npcs + bosses + crops (entities in unexplored fog stay hidden)
    const vx0 = cx - halfW - 4, vx1 = cx + halfW + 4;
    const vy0 = cy - halfH - 4, vy1 = cy + halfH + 4;
    const seen = (x: number, y: number) => this.world.isExplored(x, y);
    renderMobs(this.batch, this.mobs, this.lighting, this.atlas, df, vx0, vy0, vx1, vy1, seen);
    renderNpcs(this.batch, this.npcs, this.lighting, this.atlas, df, vx0, vy0, vx1, vy1, seen);
    renderBosses(this.batch, this.bosses, this.lighting, this.atlas, df, vx0, vy0, vx1, vy1, seen);
    renderCrops(this.batch, this.crops, this.lighting, this.atlas, df, vx0, vy0, vx1, vy1);
    for (const pj of this.projectiles) {
      this.batch.push(pj.x - 0.2, pj.y - 0.2, 0.4, 0.4, white[0], white[1], white[2], white[3], 1, 0.55, 0.1, 0.95);
      this.batch.push(pj.x - 0.35, pj.y - 0.35, 0.7, 0.7, white[0], white[1], white[2], white[3], 1, 0.4, 0.05, 0.25);
    }
    // skeleton bones (server/local sim projectiles)
    const boneUv = this.atlas.uvFor(B.BONE, 0);
    for (const bp of this.view!.mobProjs) {
      this.batch.push(bp.x - 0.16, bp.y - 0.16, 0.32, 0.32, boneUv[0], boneUv[1], boneUv[2], boneUv[3], 1, 1, 1, 1);
    }

    // players: local + remote share the quad code
    for (const lp of this.players) {
      if (!lp.dead) this.drawLocalPlayer(lp, df);
    }
    for (const rp of this.remotePlayers.values()) this.drawRemotePlayer(rp, df);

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

    // floating labels (P2 + remote players) follow every frame
    this.updateLabels();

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
      this.ui.refreshPlayer2(this.mode === 'coop' && this.players[1] ? this.players[1].state : null);
      this.ui.drawMinimap(this.minimap, p.x + PLAYER_W / 2, p.y + PLAYER_H / 2, viewW);
    }
  }

  private drawLocalPlayer(lp: LocalPlayer, df: number): void {
    const p = lp.state;
    const cxT = Math.floor(p.x + PLAYER_W / 2), cyT = Math.floor(p.y + PLAYER_H / 2);
    const sky = this.lighting.skyAt(cxT, cyT);
    const blk = Math.max(this.lighting.blockAt(cxT, cyT), p.lightEffect > 0 ? 0.9 : 0);
    let [r, g, b] = lightTint(sky, blk, df);
    if (p.invulnTimer > 0 && Math.floor(performance.now() / 100) % 2 === 0) { r = 1.4; g = 0.5; b = 0.5; }
    const moving = Math.abs(p.vx) > 0.05 && p.grounded;
    const pframe = moving ? 1 + (Math.floor(performance.now() / 140) % 2) : 0;
    const uv = this.atlas.playerUVs[pframe];
    const bob = moving ? Math.sin(performance.now() / 90) * 0.06 : 0;
    this.batch.push(p.x, p.y + bob, PLAYER_W, PLAYER_H, uv[0], uv[1], uv[2], uv[3], r, g, b, 1, !p.facing);
    // held item in hand
    const heldItem = p.inventory[p.selectedSlot];
    if (heldItem) {
      const [hu0, hv0, hu1, hv1] = this.atlas.uvFor(heldItem.id, 0);
      const hx = p.facing ? p.x + 1.05 : p.x - 0.75;
      const hy = p.y + 1.3 + (lp.frame.mine ? Math.sin(performance.now() / 70) * 0.15 : 0);
      this.batch.push(hx, hy, 0.7, 0.7, hu0, hv0, hu1, hv1, r, g, b, 1);
    }
    // glow when light potion active
    if (p.lightEffect > 0) {
      const w = this.atlas.uvFor(-1, 0);
      this.batch.push(p.x - 1.2, p.y - 0.7, PLAYER_W + 2.4, PLAYER_H + 1.4,
        w[0], w[1], w[2], w[3], 1, 0.95, 0.7, 0.12);
    }
  }

  private drawRemotePlayer(rp: RemotePlayerClient, df: number): void {
    const s = rp.s;
    if (s.dead) return;   // the nameplate shows the skull instead
    const cxT = Math.floor(rp.rx + PLAYER_W / 2), cyT = Math.floor(rp.ry + PLAYER_H / 2);
    if (!this.world.isExplored(cxT, cyT)) return;   // hidden inside unexplored fog
    const sky = this.lighting.skyAt(cxT, cyT);
    const blk = this.lighting.blockAt(cxT, cyT);
    const [r, g, b] = lightTint(sky, blk, df);
    const moving = Math.abs(s.vx) > 0.05 && s.grounded;
    const pframe = moving ? 1 + (Math.floor(performance.now() / 140) % 2) : 0;
    const uv = this.atlas.playerUVs[pframe];
    const bob = moving ? Math.sin(performance.now() / 90) * 0.06 : 0;
    this.batch.push(rp.rx, rp.ry + bob, PLAYER_W, PLAYER_H, uv[0], uv[1], uv[2], uv[3], r, g, b, 1, !s.facing);
    if (s.heldId > 0) {
      const [hu0, hv0, hu1, hv1] = this.atlas.uvFor(s.heldId, 0);
      const hx = s.facing ? rp.rx + 1.05 : rp.rx - 0.75;
      this.batch.push(hx, rp.ry + 1.3, 0.7, 0.7, hu0, hv0, hu1, hv1, r, g, b, 1);
    }
  }

  /** DOM name/health labels above P2 (co-op) and remote players (online). */
  private updateLabels(): void {
    const entries: { id: number; text: string; sub: string; sx: number; sy: number }[] = [];
    if (this.mode === 'coop' && this.players[1] && !this.players[1].dead) {
      const p = this.players[1].state;
      const s = this.worldToScreen(p.x + PLAYER_W / 2, p.y - 1.2);
      entries.push({ id: -2, text: 'P2', sub: `${Math.ceil(p.health)} / ${p.maxHealth}`, sx: s.sx, sy: s.sy });
    }
    if (this.mode === 'online') {
      for (const rp of this.remotePlayers.values()) {
        const s = this.worldToScreen(rp.rx + PLAYER_W / 2, rp.ry - 1.2);
        const sub = rp.s.dead ? '☠' : `LV ${rp.s.level} · ${Math.ceil(Math.max(0, rp.s.hp))} / ${rp.s.maxHp}`;
        entries.push({ id: rp.id, text: rp.name, sub, sx: s.sx, sy: s.sy });
      }
    }
    this.ui.updatePlayerLabels(entries);
  }

  // ------------------------------------------------------------------ net (client)
  private addRemotePlayer(info: RemotePlayerInfo): void {
    const existing = this.remotePlayers.get(info.id);
    if (existing) {
      existing.name = info.name;
      existing.s = info.s;
      return;
    }
    this.remotePlayers.set(info.id, {
      id: info.id, name: info.name, s: info.s,
      rx: info.s.x, ry: info.s.y,
    });
  }

  /** Apply all queued server messages (called at the top of every tick). */
  private applyNetMessages(): void {
    const msgs = this.net!.drain();
    for (const m of msgs) {
      switch (m.t) {
        case 'joined':
          this.addRemotePlayer(m.player);
          this.ui.toast(`${m.player.name} ist beigetreten`, 'gold');
          break;
        case 'left': {
          const rp = this.remotePlayers.get(m.playerId);
          if (rp) this.ui.toast(`${rp.name} hat das Spiel verlassen`);
          this.remotePlayers.delete(m.playerId);
          break;
        }
        case 'pState': {
          let rp = this.remotePlayers.get(m.playerId);
          if (rp) rp.s = m.s;
          else this.addRemotePlayer({ id: m.playerId, name: `Spieler ${m.playerId}`, s: m.s });
          break;
        }
        case 'snapshot':
          this.applySnapshot(m);
          break;
        case 'tilesDiff':
          for (const e of m.tiles) {
            this.netWorld?.set(e.x, e.y, e.t);
            this.netLighting?.relight(e.x, e.y);
          }
          break;
        case 'mobDied': {
          // visual cleanup for everyone
          const i = this.netMobs.findIndex(mm => mm.id === m.mobId);
          if (i >= 0) { this.netMobs.splice(i, 1); this.mobLerp.delete(m.mobId); }
          this.particles.burst(m.x, m.y, '#ff5252', 8, 0.35);
          if (m.killerId === this.myId) this.grantMobRewards(this.primary, m.type, m.x, m.y);
          break;
        }
        case 'bossDied': {
          const i = this.netBosses.findIndex(bb => bb.id === m.bossId);
          if (i >= 0) { this.netBosses.splice(i, 1); this.bossLerp.delete(m.bossId); }
          this.particles.burst(m.x + 1.5, m.y + 1.5, '#ffd700', 30, 0.6);
          playSound('levelup');
          this.ui.toast(`${BOSS_STATS[m.type].name} defeated!`, 'gold');
          if (m.killerId === this.myId) this.grantBossRewards(this.primary, m.type, m.x, m.y);
          break;
        }
        case 'bossSpawn':
          break;   // the boss shows up in the next snapshot: the HUD announces it
        case 'playerHurt':
          this.damagePlayer(this.primary, m.dmg, m.kx, m.ky);
          break;
        case 'harvestResult': {
          if (!m.ok) break;
          const def = CROP_DEFS[m.cropType];
          if (!def) break;
          const p = this.primary.state;
          addItemSafe(p.inventory, def.item, m.itemN);
          addItemSafe(p.inventory, def.seeds, m.seedsN);
          this.floatTextAtWorld(m.x + 0.5, m.y, `+${m.itemN} ${def.name}`, '#ffd700');
          this.onGathered(this.primary, def.item, m.itemN);
          this.uiRefresh = 1000;
          break;
        }
      }
    }
  }

  /** Replace the mob/boss/crop/furnace mirrors from a periodic snapshot. */
  private applySnapshot(m: Extract<ServerMsg, { t: 'snapshot' }>): void {
    this.netWorld!.time = m.time;

    // skeleton bones: replace in place so the WorldView reference stays valid
    this.netProjs.length = 0;
    for (const p of m.projs) {
      this.netProjs.push({ id: p.id, x: p.x, y: p.y, vx: p.vx, vy: p.vy });
    }

    // mobs (in-place array maintenance so the WorldView reference stays valid)
    const seenM = new Set<number>();
    for (const s of m.mobs) {
      seenM.add(s.id);
      let mm: Mob | undefined = this.netMobs.find(x => x.id === s.id);
      if (!mm) {
        const st = MOB_STATS[s.type];
        mm = {
          id: s.id, x: s.x, y: s.y, vx: 0, vy: 0, w: st.w, h: st.h,
          type: s.type, hp: s.hp, facing: s.facing, hurtTimer: s.hurtTimer,
          attackCd: 0, fuse: 0,
        };
        this.netMobs.push(mm);
      } else {
        mm.hp = s.hp;
        mm.facing = s.facing;
        mm.hurtTimer = s.hurtTimer;
      }
      this.mobLerp.set(s.id, { x: s.x, y: s.y });
    }
    for (let i = this.netMobs.length - 1; i >= 0; i--) {
      if (!seenM.has(this.netMobs[i].id)) {
        this.mobLerp.delete(this.netMobs[i].id);
        this.netMobs.splice(i, 1);
      }
    }

    // bosses
    const seenB = new Set<number>();
    for (const s of m.bosses) {
      seenB.add(s.id);
      let bb: Boss | undefined = this.netBosses.find(x => x.id === s.id);
      if (!bb) {
        bb = {
          id: s.id, x: s.x, y: s.y, vx: s.vx, vy: 0, type: s.type,
          life: s.life, maxLife: s.maxLife, cooldown: 60, phase: s.phase,
          hurtTimer: s.hurtTimer, touchCd: 0,
        };
        this.netBosses.push(bb);
      } else {
        bb.x = s.x; bb.y = s.y; bb.vx = s.vx;
        bb.life = s.life; bb.maxLife = s.maxLife;
        bb.phase = s.phase; bb.hurtTimer = s.hurtTimer;
      }
      // bosses are chunky; snap instead of lerping
      this.bossLerp.set(s.id, { x: s.x, y: s.y });
    }
    for (let i = this.netBosses.length - 1; i >= 0; i--) {
      if (!seenB.has(this.netBosses[i].id)) {
        this.bossLerp.delete(this.netBosses[i].id);
        this.netBosses.splice(i, 1);
      }
    }

    // crops + furnaces: full replace (content only; arrays/maps keep identity)
    this.netCrops.length = 0;
    this.netCrops.push(...m.crops);
    this.netFurnaces.clear();
    for (const [k, f] of Object.entries(m.furnaces || {})) this.netFurnaces.set(k, f);
  }

  /** Exponential lerp of mirrored entities toward their last reported positions. */
  private lerpNetEntities(): void {
    for (const m of this.netMobs) {
      const t = this.mobLerp.get(m.id);
      if (t) { m.x += (t.x - m.x) * 0.35; m.y += (t.y - m.y) * 0.35; }
    }
    for (const b of this.netBosses) {
      const t = this.bossLerp.get(b.id);
      if (t) { b.x += (t.x - b.x) * 0.5; b.y += (t.y - b.y) * 0.5; }
    }
    for (const rp of this.remotePlayers.values()) {
      rp.rx += (rp.s.x - rp.rx) * 0.35;
      rp.ry += (rp.s.y - rp.ry) * 0.35;
    }
  }

  // ------------------------------------------------- content: quests & achievements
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

  private progressQuest(lp: LocalPlayer, type: string, targetId: number | string | undefined, n: number): void {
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
        this.addXp(lp, 50);
        lp.state.shards += def.shards;
        if (def.items) for (const it of def.items) addItemSafe(lp.state.inventory, it.id, it.count);
        this.ui.banner('quest', def.title, this.rewardHtml(def.shards, def.items));
        this.uiRefresh = 1000;
      } else {
        this.uiRefresh = 1000;
      }
    }
  }

  private checkAchievements(lp: LocalPlayer): void {
    const p = lp.state;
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
        this.ui.banner('achievement', def.name, this.rewardHtml(def.shards, def.items));
        this.uiRefresh = 1000;
      }
    }
  }

  private onGathered(lp: LocalPlayer, id: number, n: number): void {
    this.stats.gathered[id] = (this.stats.gathered[id] ?? 0) + n;
    this.progressQuest(lp, 'gather', id, n);
    this.checkAchievements(lp);
  }

  private onPlaced(lp: LocalPlayer, blockId: number, tx: number, ty: number): void {
    this.stats.built++;
    this.progressQuest(lp, 'build', blockId, 1);
    this.checkAchievements(lp);
    if (this.net) {
      // the server validates the placement, applies it and handles boss summoning
      this.net.send({ t: 'place', x: tx, y: ty, blockId });
    } else {
      // local boss summoning (original behavior)
      this.sim!.checkBossSummon(blockId, tx, ty);
    }
  }

  private grantBossRewards(lp: LocalPlayer, type: BossType, x: number, y: number): void {
    const stats = BOSS_STATS[type];
    this.addXp(lp, stats.xp);
    for (const l of stats.loot) {
      addItemSafe(lp.state.inventory, l.id, l.count);
      this.floatTextAtWorld(x + 1.5, y, `+${l.count} ${itemName(l.id)}`, '#ffd700');
    }
    this.stats.bossesKilled++;
    this.progressQuest(lp, 'boss', undefined, 1);
    this.checkAchievements(lp);
    this.uiRefresh = 1000;
  }

  private killBoss(lp: LocalPlayer, boss: Boss): void {
    if (this.net) {
      // prediction only removes it visually; the server decides attribution
      // and sends bossDied → grantBossRewards exactly once
      const i = this.netBosses.indexOf(boss);
      if (i >= 0) { this.netBosses.splice(i, 1); this.bossLerp.delete(boss.id); }
      return;
    }
    this.sim!.removeBoss(boss);
    const BS = BOSS_STATS[boss.type].size ?? 3;
    this.particles.burst(boss.x + BS / 2, boss.y + BS / 2, '#ffd700', 30, 0.6);
    this.ui.toast(`${BOSS_STATS[boss.type].name} defeated!`, 'gold');
    this.grantBossRewards(lp, boss.type, boss.x, boss.y);
  }

  private attackBoss(lp: LocalPlayer, boss: Boss): void {
    const item = lp.state.inventory[lp.state.selectedSlot];
    const crit = Math.random() < CRIT_CHANCE;
    const damage = ((item ? ITEM_DEFS[item.id]?.damage ?? 1 : 1) + lp.state.skills.strength * 2) * (crit ? CRIT_MULT : 1);
    boss.life -= damage;
    boss.hurtTimer = 150;
    this.floatTextAtWorld(boss.x + (BOSS_STATS[boss.type].size ?? 3) / 2, boss.y, crit ? `CRIT -${damage}` : `-${damage}`, '#ff5252', crit);
    this.particles.burst(boss.x + (BOSS_STATS[boss.type].size ?? 3) / 2, boss.y + (BOSS_STATS[boss.type].size ?? 3) / 2, '#ff5252');
    playSound(crit ? 'crit' : 'hit');
    this.net?.send({ t: 'attackBoss', bossId: boss.id, dmg: damage });
    if (boss.life <= 0) this.killBoss(lp, boss);
  }

  /** Mob died (local sim or online prediction). Rewards are attributed once. */
  private onMobKilled(lp: LocalPlayer, mob: Mob): void {
    if (this.net) {
      // prediction only removes it visually; the server decides attribution
      // and sends mobDied → grantMobRewards exactly once
      const i = this.netMobs.indexOf(mob);
      if (i >= 0) { this.netMobs.splice(i, 1); this.mobLerp.delete(mob.id); }
      return;
    }
    this.sim!.removeMob(mob);
    this.particles.burst(mob.x, mob.y, '#ff5252', 8, 0.35);
    this.grantMobRewards(lp, mob.type, mob.x, mob.y);
  }

  private grantMobRewards(lp: LocalPlayer, type: MobType, x: number, y: number): void {
    this.addXp(lp, MOB_STATS[type].xp);
    this.stats.kills++;
    this.progressQuest(lp, 'kill', type, 1);
    this.checkAchievements(lp);
    const table = LOOT_TABLES[type];
    if (table) {
      for (const entry of table) {
        if (Math.random() < entry.chance) {
          const amount = Math.floor(entry.min + Math.random() * (entry.max - entry.min + 1));
          if (amount > 0) {
            addItemSafe(lp.state.inventory, entry.itemId, amount);
            this.floatTextAtWorld(x, y, `+${amount} ${itemName(entry.itemId)}`, '#ffd700');
          }
        }
      }
    }
    this.uiRefresh = 1000;
  }

  // ------------------------------------------------- farming
  private hoeUsed(tx: number, ty: number): boolean {
    const t = this.world.getSafe(tx, ty);
    if (t !== B.GRASS && t !== B.DIRT) return false;
    this.world.set(tx, ty, B.FARMLAND);
    this.lighting.relight(tx, ty);
    this.net?.send({ t: 'till', x: tx, y: ty });
    return true;
  }

  private plantSeed(lp: LocalPlayer, tx: number, ty: number, seedId: number): boolean {
    if (this.world.getSafe(tx, ty) !== B.AIR) return false;
    if (this.world.getSafe(tx, ty + 1) !== B.FARMLAND) return false;
    if (this.crops.some(c => c.x === tx && c.y === ty)) return false;
    const type = seedId === B.WHEAT_SEEDS ? B.WHEAT : seedId === B.CARROT_SEEDS ? B.CARROT : B.POTATO;
    this.crops.push({ x: tx, y: ty, type, stage: 0, timer: 0 });
    this.net?.send({ t: 'plant', x: tx, y: ty, seedId });
    return true;
  }

  private harvestCrop(lp: LocalPlayer, tx: number, ty: number): boolean {
    const idx = this.crops.findIndex(c => c.x === tx && c.y === ty);
    if (idx < 0) return false;
    const c = this.crops[idx];
    if (c.stage < 3) return false;
    this.crops.splice(idx, 1);
    if (this.net) {
      // the server rolls the yield and replies with harvestResult
      this.net.send({ t: 'harvest', x: tx, y: ty });
      return true;
    }
    const def = CROP_DEFS[c.type];
    const yieldN = 1 + Math.floor(Math.random() * 2);
    addItemSafe(lp.state.inventory, def.item, yieldN);
    addItemSafe(lp.state.inventory, def.seeds, 1 + Math.floor(Math.random() * 2));
    this.floatTextAtWorld(tx + 0.5, ty, `+${yieldN} ${def.name}`, '#ffd700');
    this.onGathered(lp, def.item, yieldN);
    return true;
  }

  // ------------------------------------------------- fishing
  private updateFishing(lp: LocalPlayer): void {
    // a window only interrupts the window owner's fishing (co-op rule)
    if (lp.dead || (lp === this.primary && this.ui.anyWindowOpen())) { lp.fishing = null; return; }
    const p = lp.state;
    const rod = p.inventory[p.selectedSlot];
    const targetWater = lp.interaction.targetBlock === B.WATER;
    const canFish = !!rod && rod.id === B.FISHING_ROD && targetWater;
    if (canFish && !lp.fishing) {
      lp.fishing = { timer: 0, duration: 180 + Math.floor(Math.random() * 120) };
    } else if (!canFish && lp.fishing) {
      lp.fishing = null;
    } else if (lp.fishing) {
      lp.fishing.timer++;
      if (lp.fishing.timer >= lp.fishing.duration) {
        const roll = Math.random();
        let acc = 0;
        for (const f of FISH_TABLE) {
          acc += f.chance;
          if (roll <= acc) {
            addItemSafe(p.inventory, f.id, 1);
            this.floatTextAtWorld(p.x + 0.75, p.y - 0.5, `Caught: ${f.name}`, '#7ec8ff');
            this.onGathered(lp, f.id, 1);
            break;
          }
        }
        playSound('craft');
        lp.fishing = null;
      }
    }
  }

  // ------------------------------------------------- spells
  private castSpell(lp: LocalPlayer): void {
    const p = lp.state;
    if (lp.dead || this.ui.anyWindowOpen()) return;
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
      const tx = lp.frame.cursor.x, ty = lp.frame.cursor.y;
      const dx = tx - px, dy = ty - py;
      const d = Math.hypot(dx, dy) || 1;
      const speed = 0.55;
      this.projectiles.push({
        x: px, y: py,
        vx: (dx / d) * speed, vy: (dy / d) * speed,
        life: Math.ceil((spell.range ?? 24) / speed),
        dmg: spell.dmg ?? 25,
        owner: lp,
      });
      playSound('jump');
    }
    this.uiRefresh = 1000;
  }

  // ------------------------------------------------- npc trade
  private doTrade(npcIndex: number, tradeIndex: number): void {
    const npc = this.npcs[npcIndex];
    if (!npc) return;
    const trade = NPC_DEFS[npc.type].trades[tradeIndex];
    if (!trade) return;
    const inv = this.primary.state.inventory;
    if (countItemSafe(inv, trade.give.id) < trade.give.count) {
      this.ui.toast('Not enough items', 'red');
      return;
    }
    removeItemSafe(inv, trade.give.id, trade.give.count);
    addItemSafe(inv, trade.receive.id, trade.receive.count);
    playSound('craft');
    this.ui.toast(`Traded for ${itemName(trade.receive.id)}`, 'gold');
    this.uiRefresh = 1000;
  }

  private biomeAt(x: number): string | null {
    return biomeAtRatio(x / this.world.w);
  }

  // ------------------------------------------------------------------ combat & xp
  damagePlayer(lp: LocalPlayer, raw: number, kx: number, ky: number): void {
    const p = lp.state;
    if (lp.dead || p.invulnTimer > 0) return;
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
    p.vx += kx; p.vy += ky;
    playSound('hurt');
    this.floatTextAtWorld(p.x + 0.75, p.y - 0.3, `-${dmg}`, '#ff5252');
    this.particles.burst(p.x, p.y + 1, '#ff5252');
    if (lp === this.primary) this.shake();
    this.uiRefresh = 1000;
    if (p.health <= 0) {
      p.health = 0;
      lp.dead = true;
      lp.deadTicks = 0;
      playSound('death');
      if (this.mode === 'coop') {
        this.ui.toast(lp === this.primary ? 'P1 ist gestorben — Respawn in 3 s' : 'P2 ist gestorben — Respawn in 3 s', 'red');
      } else {
        this.ui.showDeath();
      }
    }
  }

  private respawnPlayer(lp: LocalPlayer): void {
    const p = lp.state;
    p.health = p.maxHealth;
    p.x = p.spawnX; p.y = p.spawnY;
    p.vx = 0; p.vy = 0;
    p.invulnTimer = 2000;
    lp.dead = false;
    lp.deadTicks = 0;
    if (lp === this.primary) this.ui.hideDeath();
    this.uiRefresh = 1000;
  }

  addXp(lp: LocalPlayer, amount: number): void {
    const p = lp.state;
    p.xp += amount;
    while (p.xp >= p.xpToNextLevel) {
      p.xp -= p.xpToNextLevel;
      p.level++;
      p.xpToNextLevel = Math.floor(p.xpToNextLevel * 1.2);
      p.maxHealth += 10;
      p.health = p.maxHealth;
      p.shards += 3;
      this.levelUp(lp);
    }
    // bigger XP gains show as a green number above the player
    if (amount >= XP_FLOAT_MIN && !lp.dead) {
      const s = this.worldToScreen(p.x + PLAYER_W / 2, p.y - 0.6);
      const cx = s.sx < -1000 ? window.innerWidth / 2 : s.sx;
      const cy = s.sx < -1000 ? window.innerHeight / 2 : s.sy;
      this.ui.floatText(cx, cy, `+${amount} XP`, '', 'xp');
    }
    this.uiRefresh = 1000;
  }

  /** Level-up: a shard ring, sparks, the sign with its fanfare and a short zoom punch. */
  private levelUp(lp: LocalPlayer): void {
    const p = lp.state;
    this.particles.ring(p.x + PLAYER_W / 2, p.y + PLAYER_H / 2, '#a6c97a', 28, 0.3);
    this.particles.sparks(p.x + PLAYER_W / 2, p.y + PLAYER_H, '#fffde4', 18);
    const s = this.worldToScreen(p.x + PLAYER_W / 2, p.y + PLAYER_H / 2);
    const isPrimary = lp === this.primary;
    this.ui.banner('level', `${isPrimary ? '' : 'P2 · '}LEVEL ${p.level}`,
      '<span class="reward"><i class="px-icon px-icon-heart"></i>+10 MAX HP</span><span class="reward"><i class="px-shard"></i>+3</span>');
    // the bars and the shard counter belong to the primary player
    if (isPrimary) {
      this.ui.levelUpFx({
        sx: s.sx < -1000 ? window.innerWidth / 2 : s.sx,
        sy: s.sy < -1000 ? window.innerHeight / 2 : s.sy,
      });
    }
    this.hitStopMs = HIT_STOP_MS;
    this.zoomPulseUntil = performance.now() + ZOOM_PULSE_MS;
    this.checkAchievements(lp);
  }

  /** Banner line for a reward: shards and items with their icons. */
  private rewardHtml(shards: number, items?: { id: number; count: number }[]): string {
    const parts = [`<span class="reward"><i class="px-shard"></i>+${shards}</span>`];
    for (const it of items ?? []) {
      parts.push(`<span class="reward"><img class="px-item" src="${this.atlas.iconURL(it.id)}" alt="">+${it.count} ${itemName(it.id)}</span>`);
    }
    return parts.join('');
  }

  /** Let the camera shake (in world tiles); it alternates every 40 ms for a steppy feel. */
  shake(mag = 0.14): void {
    this.shakeMag = mag;
    this.shakeUntil = performance.now() + SHAKE_MS;
  }

  private shakeOffset(now: number): number {
    if (now >= this.shakeUntil) return 0;
    return this.shakeMag * ((this.shakeUntil - now) / SHAKE_MS) * (Math.floor(now / 40) % 2 === 0 ? 1 : -1);
  }

  // ------------------------------------------------------------------ ui callbacks
  private canCraft(r: (typeof RECIPES)[number]): boolean {
    const p = this.primary.state;
    if (r.requiresStation) {
      let found = false;
      const cx = Math.floor(p.x), cy = Math.floor(p.y);
      for (let y = cy - 5; y <= cy + 5 && !found; y++)
        for (let x = cx - 6; x <= cx + 6 && !found; x++)
          if (this.world.get(x, y) === r.requiresStation) found = true;
      if (!found) return false;
    }
    return r.ingredients.every(ing => countItemSafe(p.inventory, ing.id) >= ing.count);
  }

  private doCraft(r: (typeof RECIPES)[number]): void {
    if (!this.canCraft(r)) return;
    const p = this.primary.state;
    for (const ing of r.ingredients) removeItemSafe(p.inventory, ing.id, ing.count);
    addItemSafe(p.inventory, r.result.id, r.result.count);
    this.stats.crafted += r.result.count;
    this.progressQuest(this.primary, 'craft', r.result.id, r.result.count);
    this.checkAchievements(this.primary);
    playSound('craft');
    this.ui.toast(`Crafted ${itemName(r.result.id)} ×${r.result.count}`);
    this.uiRefresh = 1000;
  }

  private buySkill(key: string): void {
    const p = this.primary.state as any;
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
    const p = this.primary.state;
    if (index <= -4) {
      // unequip: -1 head, -2 body, -3 legs
      const slot = (['head', 'body', 'legs'] as const)[-1 - index];
      const it = p.equipment[slot];
      if (it) {
        p.equipment[slot] = null;
        addItemSafe(p.inventory, it.id, it.count);
      }
    } else {
      const s = p.inventory[index];
      if (!s) return;
      const def = ITEM_DEFS[s.id];
      if (def?.armorSlot) {
        const old = p.equipment[def.armorSlot];
        p.equipment[def.armorSlot] = { id: s.id, count: 1 };
        p.inventory[index] = null;
        if (s.count > 1) addItemSafe(p.inventory, s.id, s.count - 1);
        if (old) addItemSafe(p.inventory, old.id, old.count);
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
    let f = this.view!.furnaces.get(key);
    if (!f) {
      f = { input: null, fuel: null, output: null, progress: 0, fuelRemaining: 0, smeltTicks: 0 };
      this.view!.furnaces.set(key, f);
    }
    this.openFurnaceKey = key;
    this.net?.send({ t: 'furnaceOpen', key });
    this.ui.showWindow('furnace');
  }

  private furnaceInsert(what: 'input' | 'fuel'): void {
    const key = this.openFurnaceKey;
    if (!key) return;
    const f = this.view!.furnaces.get(key);
    if (!f) return;
    const inv = this.primary.state.inventory;
    if (what === 'input') {
      const i = inv.findIndex(s => s && smeltable(s.id));
      if (i >= 0) {
        const s = inv[i]!;
        if (f.input) addItemSafe(inv, f.input.id, f.input.count);
        f.input = { id: s.id, count: s.count };
        inv[i] = null;
      }
    } else {
      const i = inv.findIndex(s => s && (s.id === B.COAL_ORE || s.id === B.CHARCOAL));
      if (i >= 0) {
        const s = inv[i]!;
        if (f.fuel) addItemSafe(inv, f.fuel.id, f.fuel.count);
        f.fuel = { id: s.id, count: s.count };
        inv[i] = null;
      }
    }
    this.net?.send({
      t: 'furnaceSlot', key,
      slot: what, item: what === 'input' ? f.input : f.fuel,
    });
    this.uiRefresh = 1000;
  }

  private furnaceTake(): void {
    const key = this.openFurnaceKey;
    if (!key) return;
    const f = this.view!.furnaces.get(key);
    if (!f || !f.output) return;
    addItemSafe(this.primary.state.inventory, f.output.id, f.output.count);
    f.output = null;
    this.net?.send({ t: 'furnaceSlot', key, slot: 'output', item: null });
    playSound('craft');
    this.uiRefresh = 1000;
  }

  // ------------------------------------------------------------------ save/load
  private doSave(): void {
    const ok = saveGame(this.world, this.primary.state, this.view!.furnaces, {
      npcs: this.npcs,
      crops: this.crops,
      quests: this.questState,
      achievements: [...this.achievements],
      stats: this.stats,
    });
    if (ok) this.ui.stamp('SAVED');
    else this.ui.toast('Save failed (storage full?)', 'red');
  }

  private async doLoad(): Promise<void> {
    const data = loadSave();
    if (!data) { this.ui.toast('No save found', 'red'); return; }
    this.stop();
    this.ui.closeWindows();
    const world = worldFromSave(data);
    const lighting = new Lighting(world);
    lighting.computeInitial();
    const npcs = (data.npcs && data.npcs.length > 0) ? data.npcs : buildVillages(world, mulberry32(world.seed));

    this.sim = new Simulation(world, lighting, npcs, {
      onPlayerHit: (ps, dmg, kx, ky) => {
        const lp = this.players.find(x => x.state === ps);
        if (lp) this.damagePlayer(lp, dmg, kx, ky);
      },
      onBossSummoned: () => { /* the HUD announces the boss (see UI.refreshPlayer) */ },
    });
    this.view = this.sim;

    const p0 = data.player;
    if (p0.mana === undefined) {
      p0.mana = 50; p0.maxMana = 50;
      p0.spellIndex = 0; p0.spellCooldown = 0;
    }
    p0.spawnX = p0.x; p0.spawnY = p0.y;
    const lp = this.players[0];
    lp.state = p0;
    lp.interaction = new Interaction(world, lighting, this.interactionEvents(lp));
    lp.dead = false;
    lp.deadTicks = 0;
    lp.fishing = null;
    this.sim.addPlayer(p0);
    this.sim.populate(110);
    this.sim.crops.push(...(data.crops ?? []));
    for (const [k, f] of Object.entries(data.furnaces || {})) this.sim.furnaces.set(k, f);

    this.questState = data.quests ?? { progress: {}, done: [] };
    this.achievements = new Set(data.achievements ?? []);
    this.stats = data.stats ?? { gathered: {}, crafted: 0, built: 0, kills: 0, bossesKilled: 0, biomes: [] };

    this.chunks.dispose();
    this.chunks = new ChunkManager(this.scene, world, lighting, this.atlas);
    this.chunks.buildInitial(p0.x, p0.y);
    this.minimap = new Minimap(world);
    world.onReveal = (x, y) => this.minimap.updateTile(x, y);
    world.recorder = (x, y) => this.minimap.updateTile(x, y);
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
    if (vw <= 1) return this.primary.state.x;
    const viewW = (this.camera.right - this.camera.left);
    return this.camera.left + (sx / vw) * viewW;
  }
  private screenToWorldY(sy: number): number {
    // three.js top > bottom; world y is the negation (y-down world)
    const vh = window.innerHeight;
    if (vh <= 1) return this.primary.state.y;
    const viewH = (this.camera.top - this.camera.bottom);
    return -(this.camera.top - (sy / vh) * viewH);
  }

  private worldToScreen(wx: number, wy: number): { sx: number; sy: number } {
    const vw = Math.max(1, window.innerWidth), vh = Math.max(1, window.innerHeight);
    const sx = ((wx - this.camera.left) / (this.camera.right - this.camera.left)) * vw;
    const sy = ((-wy - this.camera.bottom) / (this.camera.top - this.camera.bottom)) * vh;
    return { sx: Number.isFinite(sx) ? sx : -9999, sy: Number.isFinite(sy) ? sy : -9999 };
  }

  private floatTextAtWorld(wx: number, wy: number, text: string, color: string, big = false): void {
    const { sx, sy } = this.worldToScreen(wx, wy);
    if (sx < -1000) return;
    this.ui.floatText(sx, sy, text, color, big ? 'crit' : '');
  }
}

// small local helpers (kept here to avoid circular imports with interaction)
import { addItem, countItem, removeItem, smeltRecipeFor, CRIT_CHANCE, CRIT_MULT } from './interaction';
function addItemSafe(inv: PlayerState['inventory'], id: number, n: number): void { addItem(inv, id, n); }
function countItemSafe(inv: PlayerState['inventory'], id: number): number { return countItem(inv, id); }
function removeItemSafe(inv: PlayerState['inventory'], id: number, n: number): void { removeItem(inv, id, n); }
function smeltable(id: number): boolean { return !!smeltRecipeFor(id); }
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
