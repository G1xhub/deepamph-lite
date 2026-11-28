// Standalone multiplayer server for the DeepAmph Three.js edition.
//
//   npm run server                       # default port 8080, random seed
//   npm run server -- --port 9000
//   npm run server -- --seed 12345
//   npm run server -- --save world.json   # persist the world every 60 s + on Ctrl+C
//
// Authority split (Terraria-style co-op trust model):
//   server:  world tiles, time, mobs/bosses (AI + hp + death), crops,
//            furnaces, action validation, player-state relay
//   client:  own player physics, inventory, XP/skills/quests, loot rolls

import { WebSocketServer, WebSocket, RawData } from 'ws';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { Simulation, makePlayer } from '../src/sim/simulation';
import { generateWorld } from '../src/worldgen';
import { Lighting } from '../src/lighting';
import { World } from '../src/world';
import { rleEncode, rleDecode } from '../src/sim/rle';
import { MINING_RANGE } from '../src/constants';
import { MAX_PLAYERS } from '../src/net/protocol';
import type {
  ClientMsg, ServerMsg, WelcomeMsg, MobSnap, BossSnap, ProjSnap, PlayerNetState,
} from '../src/net/protocol';
import type { PlayerState, Npc, Crop, FurnaceState } from '../src/types';

// ---------------------------------------------------------------- CLI
function arg(name: string, def: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
}

const PORT = Number(arg('port', '8080')) || 8080;
const SEED = (Number(arg('seed', '0')) || Date.now() % 2147483647) >>> 0;
const SAVE_FILE = arg('save', '');

// ---------------------------------------------------------------- world
interface ServerSave {
  v: number; seed: number; time: number; spawnX: number; spawnY: number;
  tiles: number[]; walls: number[];
  npcs: Npc[]; crops: Crop[];
  furnaces: Record<string, FurnaceState>;
}

let world: World;
let npcs: Npc[];
let spawnX = 0, spawnY = 0;
let savedCrops: Crop[] = [];
let savedFurnaces: [string, FurnaceState][] = [];

if (SAVE_FILE && existsSync(SAVE_FILE)) {
  console.log(`[save] loading world from ${SAVE_FILE}`);
  const data = JSON.parse(readFileSync(SAVE_FILE, 'utf8')) as ServerSave;
  world = new World();
  world.seed = data.seed;
  world.time = data.time;
  rleDecode(data.tiles, world.tiles);
  rleDecode(data.walls, world.walls);
  world.computeAllColumns();
  npcs = data.npcs ?? [];
  spawnX = data.spawnX;
  spawnY = data.spawnY;
  savedCrops = data.crops ?? [];
  savedFurnaces = Object.entries(data.furnaces ?? {});
} else {
  console.log(`[worldgen] seed ${SEED}`);
  const res = await generateWorld(SEED, (f, l) => console.log(`[worldgen ${Math.round(f * 100)}%] ${l}`));
  world = res.world;
  npcs = res.npcs;
  spawnX = res.spawnX + 0.25;
  spawnY = res.spawnY;
}

console.log('[lighting] computing…');
const lighting = new Lighting(world);
lighting.computeInitial();
console.log('[lighting] done');

// ---------------------------------------------------------------- simulation
const byPlayer = new Map<PlayerState, Client>();

const sim = new Simulation(world, lighting, npcs, {
  onPlayerHit: (p, dmg, kx, ky) => {
    const c = byPlayer.get(p);
    if (c) sendTo(c, { t: 'playerHurt', dmg, kx, ky });
  },
  onBossSummoned: (type, x, y) => {
    broadcast({ t: 'bossSpawn', type, x, y });
    console.log(`[boss] ${type} awakened at ${Math.round(x)},${Math.round(y)}`);
  },
});
sim.enableRecording();
sim.populate(110);
sim.crops.push(...savedCrops);
for (const [k, f] of savedFurnaces) sim.furnaces.set(k, f);

// ---------------------------------------------------------------- networking
const wss = new WebSocketServer({ port: PORT });
const clients = new Set<Client>();
let nextPlayerId = 1;
let tickCount = 0;

interface Client {
  ws: WebSocket;
  id: number;
  name: string;
  player: PlayerState;       // positional mirror (client-authoritative movement)
  lastState: PlayerNetState;
}

function sendRaw(ws: WebSocket, msg: ServerMsg): void {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}
function sendTo(c: Client, msg: ServerMsg): void { sendRaw(c.ws, msg); }
function broadcast(msg: ServerMsg): void { for (const c of clients) sendRaw(c.ws, msg); }
function broadcastExcept(ex: Client, msg: ServerMsg): void {
  for (const c of clients) if (c !== ex) sendRaw(c.ws, msg);
}

function sanitizeName(raw: string): string {
  const s = String(raw).replace(/[<>]/g, '').trim().slice(0, 16);
  return s || 'Spieler';
}

/** Range gate for tile-ish actions (slack +2 tiles to absorb latency). */
function inRange(p: PlayerState, x: number, y: number): boolean {
  const dx = x + 0.5 - (p.x + 0.75);
  const dy = y + 0.5 - (p.y + 1.5);
  return dx * dx + dy * dy <= (MINING_RANGE + 2) ** 2;
}

/** Push the authoritative tile back to a client whose action was rejected. */
function correctTile(c: Client, x: number, y: number): void {
  sendTo(c, { t: 'tilesDiff', tiles: [{ x, y, t: world.get(x, y) }] });
}

const r2 = (v: number): number => Math.round(v * 100) / 100;

function snapshot(): ServerMsg {
  const mobs: MobSnap[] = sim.mobs.map(m => ({
    id: m.id, type: m.type,
    x: r2(m.x), y: r2(m.y),
    hp: Math.ceil(m.hp), facing: m.facing, hurtTimer: m.hurtTimer,
  }));
  const bosses: BossSnap[] = sim.bosses.map(b => ({
    id: b.id, type: b.type,
    x: r2(b.x), y: r2(b.y), vx: r2(b.vx),
    life: Math.ceil(b.life), maxLife: b.maxLife, phase: b.phase, hurtTimer: b.hurtTimer,
  }));
  const projs: ProjSnap[] = sim.mobProjs.map(p => ({
    id: p.id, x: r2(p.x), y: r2(p.y), vx: r2(p.vx), vy: r2(p.vy),
  }));
  return {
    t: 'snapshot',
    time: world.time,
    mobs, bosses, projs,
    crops: sim.crops,
    furnaces: Object.fromEntries(sim.furnaces),
  };
}

function handle(c: Client, msg: ClientMsg): void {
  switch (msg.t) {
    case 'state': {
      const p = c.player;
      // positional mirror for AI targeting + range validation
      p.x = msg.s.x; p.y = msg.s.y;
      p.vx = msg.s.vx; p.vy = msg.s.vy;
      p.facing = msg.s.facing;
      // hp mirror (client-reported, trust model): dead players drop to 0 so
      // the sim's AI ignores them until respawn
      p.health = msg.s.dead ? 0 : msg.s.hp;
      c.lastState = msg.s;
      broadcastExcept(c, { t: 'pState', playerId: c.id, s: msg.s });
      break;
    }
    case 'break': {
      if (!inRange(c.player, msg.x, msg.y) || sim.breakTile(msg.x, msg.y) === -1) {
        correctTile(c, msg.x, msg.y);
      }
      // on success the diff was recorded and goes out with the next tick
      break;
    }
    case 'place': {
      const okBlock = Number.isInteger(msg.blockId) && msg.blockId > 0 && msg.blockId < 10000;
      if (!okBlock || !inRange(c.player, msg.x, msg.y) || !sim.placeTile(msg.x, msg.y, msg.blockId)) {
        correctTile(c, msg.x, msg.y);
        break;
      }
      sim.checkBossSummon(msg.blockId, msg.x, msg.y);
      break;
    }
    case 'attack': {
      const dmg = Math.max(1, Math.min(500, Math.round(msg.dmg)));
      const res = sim.attackMob(msg.mobId, dmg);
      if (res && res.killed) {
        broadcast({
          t: 'mobDied', mobId: msg.mobId, killerId: c.id,
          type: res.mob.type, x: r2(res.mob.x), y: r2(res.mob.y),
        });
      }
      break;
    }
    case 'attackBoss': {
      const dmg = Math.max(1, Math.min(500, Math.round(msg.dmg)));
      const res = sim.attackBoss(msg.bossId, dmg);
      if (res && res.killed) {
        broadcast({
          t: 'bossDied', bossId: msg.bossId, killerId: c.id,
          type: res.boss.type, x: r2(res.boss.x), y: r2(res.boss.y),
        });
      }
      break;
    }
    case 'toggleDoor': {
      if (!inRange(c.player, msg.x, msg.y) || !sim.toggleDoor(msg.x, msg.y)) {
        correctTile(c, msg.x, msg.y);
      }
      break;
    }
    case 'till': {
      if (!inRange(c.player, msg.x, msg.y) || !sim.till(msg.x, msg.y)) {
        correctTile(c, msg.x, msg.y);
      }
      break;
    }
    case 'plant': {
      // rejections heal via the next snapshot (client predicted optimistically)
      if (inRange(c.player, msg.x, msg.y)) sim.plant(msg.x, msg.y, msg.seedId);
      break;
    }
    case 'harvest': {
      const res = inRange(c.player, msg.x, msg.y) ? sim.harvest(msg.x, msg.y) : null;
      sendTo(c, {
        t: 'harvestResult', x: msg.x, y: msg.y,
        ok: !!res,
        cropType: res ? res.crop.type : 0,
        itemN: res ? res.itemN : 0,
        seedsN: res ? res.seedsN : 0,
      });
      break;
    }
    case 'furnaceOpen': {
      // create the furnace server-side so snapshots start carrying it
      const [fx, fy] = msg.key.split(',').map(Number);
      if (Number.isFinite(fx) && Number.isFinite(fy) && inRange(c.player, fx, fy)) {
        sim.getFurnace(msg.key);
      }
      break;
    }
    case 'furnaceSlot': {
      const [fx, fy] = msg.key.split(',').map(Number);
      if (Number.isFinite(fx) && Number.isFinite(fy) && inRange(c.player, fx, fy)) {
        sim.setFurnaceSlot(msg.key, msg.slot, msg.item);
      }
      break;
    }
  }
}

wss.on('connection', (ws: WebSocket) => {
  let client: Client | null = null;

  ws.on('message', (data: RawData) => {
    let msg: ClientMsg;
    try {
      msg = JSON.parse(String(data)) as ClientMsg;
    } catch {
      return;
    }

    if (!client) {
      if (msg.t !== 'hello') { ws.close(); return; }
      if (clients.size >= MAX_PLAYERS) {
        sendRaw(ws, { t: 'reject', reason: `Server voll (max ${MAX_PLAYERS} Spieler)` });
        setTimeout(() => ws.close(), 100);
        return;
      }
      client = {
        ws,
        id: nextPlayerId++,
        name: sanitizeName(msg.name),
        player: makePlayer(spawnX, spawnY),
        lastState: {
          x: spawnX, y: spawnY, vx: 0, vy: 0, facing: true, grounded: true,
          hp: 100, maxHp: 100, level: 1, heldId: 0,
        },
      };
      clients.add(client);
      byPlayer.set(client.player, client);
      sim.addPlayer(client.player);

      const welcome: WelcomeMsg = {
        t: 'welcome',
        playerId: client.id,
        spawn: { x: spawnX, y: spawnY },
        seed: world.seed,
        time: world.time,
        tiles: rleEncode(world.tiles),
        walls: rleEncode(world.walls),
        npcs,
        crops: sim.crops,
        furnaces: Object.fromEntries(sim.furnaces),
        players: [...clients]
          .filter(o => o !== client)
          .map(o => ({ id: o.id, name: o.name, s: o.lastState })),
      };
      sendTo(client, welcome);
      broadcastExcept(client, { t: 'joined', player: { id: client.id, name: client.name, s: client.lastState } });
      console.log(`[net] ${client.name} (id ${client.id}) joined — ${clients.size} online`);
      return;
    }

    handle(client, msg);
  });

  ws.on('close', () => {
    if (!client) return;
    clients.delete(client);
    byPlayer.delete(client.player);
    sim.removePlayer(client.player);
    broadcast({ t: 'left', playerId: client.id });
    console.log(`[net] ${client.name} left — ${clients.size} online`);
  });

  ws.on('error', (err) => console.warn('[net] socket error:', err.message));
});

// ---------------------------------------------------------------- main loop
setInterval(() => {
  sim.tick(false);

  const diffs = sim.drainDiffs();
  if (diffs.length > 0) broadcast({ t: 'tilesDiff', tiles: diffs });

  if (++tickCount % 6 === 0) broadcast(snapshot());
}, 1000 / 60);

// ---------------------------------------------------------------- persistence
function persist(): void {
  if (!SAVE_FILE) return;
  const data: ServerSave = {
    v: 1,
    seed: world.seed,
    time: world.time,
    spawnX, spawnY,
    tiles: rleEncode(world.tiles),
    walls: rleEncode(world.walls),
    npcs,
    crops: sim.crops,
    furnaces: Object.fromEntries(sim.furnaces),
  };
  try {
    writeFileSync(SAVE_FILE, JSON.stringify(data));
    console.log(`[save] world persisted to ${SAVE_FILE}`);
  } catch (e) {
    console.warn('[save] failed:', e);
  }
}

if (SAVE_FILE) setInterval(persist, 60_000);
process.on('SIGINT', () => {
  console.log('\n[server] shutting down…');
  persist();
  process.exit(0);
});

// ---------------------------------------------------------------- banner
const nets = networkInterfaces();
const lanIps: string[] = [];
for (const list of Object.values(nets)) {
  for (const ni of list ?? []) {
    if (ni.family === 'IPv4' && !ni.internal) lanIps.push(ni.address);
  }
}
console.log('──────────────────────────────────────────────');
console.log(`  DeepAmph Multiplayer-Server`);
console.log(`  lokal:   ws://localhost:${PORT}`);
for (const ip of lanIps) console.log(`  LAN:     ws://${ip}:${PORT}`);
if (SAVE_FILE) console.log(`  Welt:    ${SAVE_FILE} (Autosave alle 60 s)`);
console.log(`  Spieler: max ${MAX_PLAYERS} · Co-op`);
console.log('──────────────────────────────────────────────');
