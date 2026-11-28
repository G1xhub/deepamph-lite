// World generation, ported from the original utils/worldGen.ts but writing
// into flat typed arrays and running phase-by-phase so the loading screen can
// show progress without freezing.

import { B, Npc, NpcType } from './types';
import { World } from './world';
import { WORLD_W, WORLD_H } from './constants';

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const yieldFrame = () => new Promise<void>(r => setTimeout(r, 0));

/** Biome bands by x-ratio — single source of truth (worldgen, biome
 *  discovery, mob spawning, boss summoning). */
export function biomeAtRatio(r: number): string {
  if (r < 0.08) return 'Desert';
  if (r < 0.15) return 'Snow';
  if (r < 0.30) return 'Jungle';
  if (r < 0.40) return 'Ocean';
  if (r < 0.90) return 'Forest';
  if (r < 0.95) return 'Nether';
  return 'Forest';
}

export interface GenResult {
  world: World;
  spawnX: number;
  spawnY: number;
  npcs: Npc[];
}

export async function generateWorld(
  seed: number,
  onProgress: (frac: number, label: string) => void
): Promise<GenResult> {
  const world = new World();
  world.seed = seed;
  const rng = mulberry32(seed);
  const rnd = (lo: number, hi: number) => lo + rng() * (hi - lo);
  const surfaceLevel = Math.floor(WORLD_H * 0.15); // 240

  // ---- 1. Heightmap ----
  onProgress(0.02, 'Raising mountains…');
  await yieldFrame();
  const heights = new Int16Array(WORLD_W);
  for (let x = 0; x < WORLD_W; x++) {
    const noise = Math.sin(x * 0.008) * 6 + Math.sin(x * 0.003) * 8 + Math.sin(x * 0.015) * 2;
    heights[x] = surfaceLevel + Math.floor(noise);
  }
  for (let pass = 0; pass < 5; pass++) {
    const prev = heights.slice();
    for (let x = 1; x < WORLD_W - 1; x++) {
      heights[x] = Math.floor((prev[x - 1] + prev[x] + prev[x + 1]) / 3);
    }
  }

  // Ocean water levels (depressions only), ported from original
  const waterLevels: (number | null)[] = new Array(WORLD_W).fill(null);
  for (let x = 0; x < WORLD_W; x++) {
    const ratio = x / WORLD_W;
    if (ratio >= 0.30 && ratio < 0.40) {
      const lh = x > 0 ? heights[x - 1] : heights[x];
      const rh = x < WORLD_W - 1 ? heights[x + 1] : heights[x];
      const ch = heights[x];
      if ((ch < lh - 3 && ch < rh - 3) || ch <= Math.min(lh, rh) - 2) waterLevels[x] = ch;
    }
  }

  // ---- 2. Base terrain, strata, ores, walls ----
  onProgress(0.06, 'Filling the underground…');
  const tiles = world.tiles, walls = world.walls;
  for (let x = 0; x < WORLD_W; x++) {
    const h = heights[x];
    const wl = waterLevels[x];
    const ratio = x / WORLD_W;
    const biome = biomeAtRatio(ratio);
    const isDesert = biome === 'Desert';
    const isSnow = biome === 'Snow';
    const isJungle = biome === 'Jungle';
    const isOcean = biome === 'Ocean';
    const isNether = biome === 'Nether';

    for (let y = h; y < WORLD_H; y++) {
      const i = y * WORLD_W + x;
      // background walls
      if (y > h) {
        walls[i] = isDesert ? B.SAND : isSnow ? B.SNOW_BLOCK :
          (isOcean && wl !== null && y <= wl + 5) ? B.SAND :
          isNether ? B.HELLSTONE : isJungle ? B.DIRT : B.DIRT;
        if (y > h + 40) walls[i] = B.STONE;
      }
      // foreground
      if (y === h) {
        tiles[i] = isDesert ? B.SAND : isSnow ? B.SNOW_BLOCK :
          (isOcean && wl !== null && y === wl) ? B.WATER :
          isNether ? B.HELLSTONE : B.GRASS;
      } else if (y < h + 8) {
        const dirtDepth = 5 + Math.floor(rng() * 7);
        const transition = y > h + dirtDepth - 2;
        if (transition && rng() > 0.5) tiles[i] = B.STONE;
        else if (isDesert) tiles[i] = B.SAND;
        else if (isSnow) tiles[i] = B.SNOW_BLOCK;
        else if (isOcean && wl !== null && y > wl && y <= wl + 3) tiles[i] = B.SAND;
        else if (isNether) tiles[i] = B.HELLSTONE;
        else tiles[i] = B.DIRT;
      } else if (y > WORLD_H - 20) {
        tiles[i] = B.BEDROCK;
      } else {
        const r = rng();
        const depth = y / WORLD_H;
        if (depth > 0.5) {
          if (r > 0.998 && depth > 0.9) tiles[i] = B.DIAMOND_ORE;
          else if (r > 0.996 && depth > 0.85) tiles[i] = B.PLATINUM_ORE;
          else if (r > 0.995 && depth > 0.8) tiles[i] = B.ADAMANTITE_ORE;
          else if (r > 0.99) tiles[i] = B.MITHRIL_ORE;
          else if (r > 0.985) tiles[i] = B.GOLD_ORE;
          else if (r > 0.97) tiles[i] = B.IRON_ORE;
          else tiles[i] = B.STONE;
        } else {
          if (r > 0.992) tiles[i] = B.GOLD_ORE;
          else if (r > 0.98 - depth * 0.02) tiles[i] = B.IRON_ORE;
          else if (r > 0.95 - depth * 0.03) tiles[i] = B.COAL_ORE;
          else tiles[i] = B.STONE;
        }
      }
    }

    // Biome surface flavor
    const surf = tiles[h * WORLD_W + x];
    if (isDesert && surf === B.SAND && rng() > 0.98 && tiles[(h - 1) * WORLD_W + x] === B.AIR) {
      tiles[(h - 1) * WORLD_W + x] = B.CACTUS;
      if (rng() > 0.5 && tiles[(h - 2) * WORLD_W + x] === B.AIR) tiles[(h - 2) * WORLD_W + x] = B.CACTUS;
    }
    if (isSnow && surf === B.SNOW_BLOCK && rng() > 0.99 && tiles[(h - 1) * WORLD_W + x] === B.AIR) {
      tiles[(h - 1) * WORLD_W + x] = B.ICE;
    }
    if (isOcean && surf === B.WATER && rng() > 0.995 && tiles[(h + 1) * WORLD_W + x] === B.SAND) {
      tiles[(h + 1) * WORLD_W + x] = B.CORAL;
    }
    if (isNether && surf === B.HELLSTONE && rng() > 0.99) {
      if (rng() > 0.5) {
        for (let ly = h; ly < h + 3 && ly < WORLD_H; ly++)
          if (tiles[ly * WORLD_W + x] === B.HELLSTONE) tiles[ly * WORLD_W + x] = B.LAVA;
      } else if (tiles[(h + 1) * WORLD_W + x] === B.HELLSTONE) {
        tiles[(h + 1) * WORLD_W + x] = B.SOUL_SAND;
      }
    }
    if (x % 256 === 0) { onProgress(0.06 + 0.30 * (x / WORLD_W), 'Filling the underground…'); await yieldFrame(); }
  }

  // ---- 3. Lakes & ponds ----
  onProgress(0.38, 'Forming lakes…');
  await yieldFrame();
  carveLakes(world, heights, rng, Math.floor(WORLD_W * 0.001), 8, 12, 2, 4);
  carveLakes(world, heights, rng, Math.floor(WORLD_W * 0.002), 3, 5, 1, 3);

  // ---- 4. Trees ----
  onProgress(0.44, 'Planting forests…');
  await yieldFrame();
  for (let x = 2; x < WORLD_W - 2; x++) {
    const h = heights[x];
    const ratio = x / WORLD_W;
    const isForest = ratio >= 0.50 || (ratio >= 0.40 && ratio < 0.50);
    const isJungle = ratio >= 0.15 && ratio < 0.30;
    if (tiles[h * WORLD_W + x] !== B.GRASS) continue;
    if (isJungle && rng() > 0.65 && x > 5 && x < WORLD_W - 5) {
      if (!crowded(tiles, x, h)) placeJungleTree(world, x, h, rng);
    } else if (isForest && rng() > 0.70 && x > 5 && x < WORLD_W - 5) {
      if (!crowded(tiles, x, h)) {
        const tr = rng();
        let type: 'oak' | 'pine' | 'beech' = 'beech';
        if (h < surfaceLevel - 10 || tr > 0.7) type = 'pine';
        else if (tr > 0.4) type = 'oak';
        placeTree(world, x, h, type, rng);
      }
    }
  }

  // ---- 5. Worm caves ----
  onProgress(0.52, 'Carving tunnels…');
  await yieldFrame();
  {
    const startY = surfaceLevel + 15, endY = Math.floor(WORLD_H * 0.45);
    const wormCount = Math.floor(WORLD_W * 0.15);
    for (let i = 0; i < wormCount; i++) {
      let x = rng() * WORLD_W;
      let y = rnd(startY, endY);
      let length = Math.floor(rnd(50, 200));
      let angle = rng() * Math.PI * 2;
      const radius = rnd(2, 4);
      while (length > 0) {
        const r2 = radius * radius;
        const cy0 = Math.floor(y - radius), cy1 = Math.ceil(y + radius);
        const cx0 = Math.floor(x - radius), cx1 = Math.ceil(x + radius);
        for (let cy = cy0; cy <= cy1; cy++) {
          for (let cx = cx0; cx <= cx1; cx++) {
            const dx = cx - x, dy = cy - y;
            if (dx * dx + dy * dy <= r2 &&
              cx >= 0 && cx < WORLD_W && cy >= startY && cy < WORLD_H - 10 &&
              tiles[cy * WORLD_W + cx] !== B.BEDROCK) {
              tiles[cy * WORLD_W + cx] = B.AIR;
            }
          }
        }
        x += Math.cos(angle);
        y += Math.sin(angle);
        angle += rnd(-0.5, 0.5);
        if (rng() > 0.7) y += 1;
        length--;
      }
    }
  }

  // ---- 6. Deep caverns (cellular automata) ----
  const cavernStart = Math.floor(WORLD_H * 0.45);
  {
    const mw = WORLD_W, mh = WORLD_H - cavernStart;
    let cave = new Uint8Array(mw * mh);
    for (let i = 0; i < cave.length; i++) cave[i] = rng() > 0.48 ? 1 : 0;
    for (let pass = 0; pass < 5; pass++) {
      onProgress(0.55 + pass * 0.03, `Carving caverns (${pass + 1}/5)…`);
      await yieldFrame();
      const next = new Uint8Array(cave);
      for (let y = 1; y < mh - 1; y++) {
        const row = y * mw;
        for (let x = 1; x < mw - 1; x++) {
          const i = row + x;
          const n =
            cave[i - mw - 1] + cave[i - mw] + cave[i - mw + 1] +
            cave[i - 1] + cave[i + 1] +
            cave[i + mw - 1] + cave[i + mw] + cave[i + mw + 1];
          next[i] = n > 4 ? 1 : n < 4 ? 0 : cave[i];
        }
      }
      cave = next;
    }
    onProgress(0.71, 'Opening caverns…');
    await yieldFrame();
    for (let y = 0; y < mh - 1; y++) {
      const wy = cavernStart + y;
      if (wy >= WORLD_H - 10) break;
      const row = y * mw;
      for (let x = 0; x < mw; x++) {
        if (cave[row + x] === 0 && tiles[wy * WORLD_W + x] !== B.BEDROCK) tiles[wy * WORLD_W + x] = B.AIR;
      }
    }
  }

  // ---- 7. Underground river ----
  onProgress(0.74, 'Flowing rivers…');
  await yieldFrame();
  {
    const centerY = Math.floor((surfaceLevel + 15 + cavernStart) / 2);
    for (let x = 0; x < WORLD_W; x++) {
      const offset = Math.sin(x * 0.02) * 20 + Math.sin(x * 0.05) * 5;
      const y = Math.floor(centerY + offset);
      for (let ry = -4; ry <= 4; ry++) {
        const wy = y + ry;
        if (wy > 0 && wy < WORLD_H - 10) {
          tiles[wy * WORLD_W + x] = ry > 0 ? B.WATER : B.AIR;
        }
      }
    }
  }

  // ---- 8. Geodes ----
  onProgress(0.77, 'Growing crystals…');
  await yieldFrame();
  for (let i = 0; i < 8; i++) {
    const cx = Math.floor(rng() * WORLD_W);
    const cy = Math.floor(rnd(cavernStart + 50, WORLD_H - 50));
    if (tiles[cy * WORLD_W + cx] === B.AIR) continue;
    const radius = Math.floor(rnd(6, 12));
    for (let y = cy - radius; y <= cy + radius; y++) {
      for (let x = cx - radius; x <= cx + radius; x++) {
        const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
        if (x >= 0 && x < WORLD_W && y >= 0 && y < WORLD_H) {
          const idx = y * WORLD_W + x;
          if (dist < radius - 2) { tiles[idx] = B.AIR; walls[idx] = B.CRYSTAL; }
          else if (dist <= radius) tiles[idx] = B.CRYSTAL;
        }
      }
    }
  }

  // ---- 9. Cave decoration ----
  onProgress(0.82, 'Decorating caves…');
  await yieldFrame();
  for (let y = surfaceLevel + 10; y < WORLD_H - 5; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const i = y * WORLD_W + x;
      if (tiles[i] !== B.AIR) {
        if (tiles[i] === B.STONE && rng() > 0.998) tiles[i] = B.FOSSIL;
        continue;
      }
      const below = tiles[i + WORLD_W] ?? B.BEDROCK;
      const above = tiles[i - WORLD_W] ?? B.BEDROCK;
      if (below !== B.AIR && below !== B.WATER && rng() > 0.985 && y > surfaceLevel + 50) {
        fillWaterPool(tiles, x, y);
      }
      if (below === B.STONE) {
        const r = rng();
        if (r > 0.9995) tiles[i] = B.CHEST;
        else if (r > 0.999) tiles[i] = B.CANDLE;
        else if (r > 0.99 && tiles[i - WORLD_W] === B.AIR && tiles[i - 2 * WORLD_W] === B.AIR) tiles[i] = B.STALAGMITE;
        else if (r > 0.96 && r <= 0.98) {
          if ((tiles[i - 1] === B.MUSHROOM || tiles[i + 1] === B.MUSHROOM) || r > 0.99) tiles[i] = B.MUSHROOM;
        } else if (r > 0.98 && y > WORLD_H * 0.4) {
          if ((tiles[i - 1] === B.GLOW_TULIP || tiles[i + 1] === B.GLOW_TULIP) || r > 0.998) tiles[i] = B.GLOW_TULIP;
        }
      }
      if (above === B.STONE) {
        const r = rng();
        if (r > 0.985 && tiles[i + WORLD_W] === B.AIR && tiles[i + 2 * WORLD_W] === B.AIR) tiles[i] = B.STALACTITE;
        else if (r > 0.96) {
          let vineY = y, len = 1 + Math.floor(rng() * 5);
          while (len > 0 && vineY < WORLD_H && tiles[vineY * WORLD_W + x] === B.AIR) {
            tiles[vineY * WORLD_W + x] = B.VINE;
            vineY++; len--;
          }
        }
      }
    }
    if (y % 128 === 0) { onProgress(0.82 + 0.08 * ((y - surfaceLevel) / WORLD_H), 'Decorating caves…'); await yieldFrame(); }
  }

  // ---- 10. Dungeons ----
  onProgress(0.92, 'Building dungeons…');
  await yieldFrame();
  {
    const dungeonCount = 3 + Math.floor(rng() * 3);
    for (let d = 0; d < dungeonCount; d++) {
      let dx = 0, dy = 0, found = false;
      for (let attempts = 0; attempts < 60; attempts++) {
        const tx = Math.floor(rng() * WORLD_W);
        const ty = Math.floor((surfaceLevel + 100) + rng() * (WORLD_H - surfaceLevel - 200));
        let solid = 0;
        for (let sy = -10; sy <= 10; sy += 2) {
          for (let sx = -10; sx <= 10; sx += 2) {
            const b = world.getSafe(tx + sx, ty + sy);
            if (b === B.STONE || b === B.DIRT || b === B.MITHRIL_ORE || b === B.IRON_ORE) solid++;
          }
        }
        if (solid > 70) { dx = tx; dy = ty; found = true; break; }
      }
      if (!found) continue;

      const rooms: { x: number; y: number; w: number; h: number; type: 'normal' | 'treasure' }[] = [];
      rooms.push({ x: dx - 8, y: dy, w: 16, h: 12, type: 'normal' });
      const roomCount = 3 + Math.floor(rng() * 4);
      for (let r = 0; r < roomCount - 1; r++) {
        rooms.push({
          x: dx + Math.floor((rng() - 0.5) * 40),
          y: dy + Math.floor((rng() - 0.5) * 34),
          w: 8 + Math.floor(rng() * 8),
          h: 6 + Math.floor(rng() * 6),
          type: rng() > 0.65 ? 'treasure' : 'normal',
        });
      }
      for (const room of rooms) {
        for (let y = room.y; y < room.y + room.h; y++) {
          for (let x = room.x; x < room.x + room.w; x++) {
            if (x > 1 && x < WORLD_W - 1 && y > 1 && y < WORLD_H - 12) tiles[y * WORLD_W + x] = B.AIR;
          }
        }
        // brick floor + walls
        for (let x = room.x - 1; x <= room.x + room.w; x++) {
          const fy = room.y + room.h;
          if (x > 1 && x < WORLD_W - 1 && fy < WORLD_H - 10) {
            tiles[fy * WORLD_W + x] = B.DUNGEON_BRICK;
            walls[fy * WORLD_W + x] = B.DUNGEON_BRICK;
            const cy = fy - 1;
            walls[cy * WORLD_W + x] = B.DUNGEON_BRICK;
          }
        }
        for (let y = room.y; y < room.y + room.h; y++) {
          for (const wx of [room.x - 1, room.x + room.w]) {
            if (wx > 1 && wx < WORLD_W - 1 && y < WORLD_H - 10) walls[y * WORLD_W + wx] = B.DUNGEON_BRICK;
          }
        }
        // ceiling
        for (let x = room.x - 1; x <= room.x + room.w; x++) {
          const cyy = room.y - 1;
          if (x > 1 && x < WORLD_W - 1 && cyy > 1) walls[cyy * WORLD_W + x] = B.DUNGEON_BRICK;
        }
        if (room.type === 'treasure') {
          const chX = room.x + Math.floor(room.w / 2), chY = room.y + room.h - 1;
          tiles[chY * WORLD_W + chX] = B.DUNGEON_CHEST;
          if (rng() > 0.5) tiles[chY * WORLD_W + chX - 1] = B.CHEST;
          // torches on walls
          tiles[(room.y) * WORLD_W + room.x + 1] = B.TORCH;
          tiles[(room.y) * WORLD_W + room.x + room.w - 2] = B.TORCH;
        }
      }
      // corridors
      for (let i = 0; i < rooms.length - 1; i++) {
        const a = rooms[i], b2 = rooms[i + 1];
        const ax = a.x + (a.w >> 1), ay = a.y + (a.h >> 1);
        const bx = b2.x + (b2.w >> 1), by = b2.y + (b2.h >> 1);
        for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) {
          for (const yy of [ay, ay + 1]) {
            if (x > 1 && x < WORLD_W - 1 && yy < WORLD_H - 10) tiles[yy * WORLD_W + x] = B.AIR;
          }
          if (ay + 2 < WORLD_H - 10) tiles[(ay + 2) * WORLD_W + x] = B.DUNGEON_BRICK;
        }
        for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) {
          for (const xx of [bx, bx + 1]) {
            if (xx > 1 && xx < WORLD_W - 1 && y < WORLD_H - 10) tiles[y * WORLD_W + xx] = B.AIR;
          }
          if (bx + 2 < WORLD_W - 1) tiles[y * WORLD_W + bx + 2] = B.DUNGEON_BRICK;
        }
      }
    }
  }

  // ---- finish ----
  onProgress(0.96, 'Settling the terrain…');
  await yieldFrame();
  world.computeAllColumns();

  // spawn near the middle on solid ground
  const midX = Math.floor(WORLD_W / 2);
  let spawnX = midX, spawnY = surfaceLevel;
  for (let x = midX; x < midX + 200; x++) {
    const y = world.surfaceY(x);
    if (y > surfaceLevel - 30 && y < surfaceLevel + 30 && world.get(x, y) === B.GRASS) {
      spawnX = x; spawnY = y; break;
    }
  }
  spawnY = world.surfaceY(spawnX) - 4;

  onProgress(0.97, 'Raising villages…');
  await yieldFrame();
  const npcs = buildVillages(world, rng);

  onProgress(0.99, 'Settling the terrain…');
  return { world, spawnX, spawnY, npcs };
}

// ---------- villages & npcs ----------
const NPC_TYPES: NpcType[] = ['merchant', 'blacksmith', 'alchemist'];
const NPC_NAMES: Record<NpcType, string> = { merchant: 'Marco', blacksmith: 'Bruno', alchemist: 'Alma' };

function findFlatSpot(world: World, startRatio: number, rng: () => number): number | null {
  for (let attempt = 0; attempt < 200; attempt++) {
    const cx = Math.floor(startRatio * WORLD_W + (rng() - 0.5) * 300);
    if (cx < 40 || cx > WORLD_W - 40) continue;
    let minH = WORLD_H, maxH = 0, grassy = 0;
    for (let dx = -12; dx <= 12; dx++) {
      const x = cx + dx;
      const y = world.surfaceY(x);
      if (y > WORLD_H - 5) { minH = WORLD_H; break; }
      if (y < minH) minH = y;
      if (y > maxH) maxH = y;
      if (world.get(x, y) === B.GRASS) grassy++;
    }
    if (grassy >= 20 && maxH - minH <= 3) return cx;
  }
  return null;
}

export function buildVillages(world: World, rng: () => number): Npc[] {
  const npcs: Npc[] = [];
  const ratios = [0.45, 0.62, 0.82];
  for (const ratio of ratios) {
    const spot = findFlatSpot(world, ratio, rng);
    if (spot === null) continue;
    const planksY = world.surfaceY(spot) - 1;
    for (let dx = -10; dx <= 10; dx++) {
      const x = spot + dx;
      if (x < 1 || x >= WORLD_W - 1) continue;
      world.setRaw(x, planksY, B.PLANKS);
      for (let dy = 1; dy <= 3; dy++) {
        const t = world.get(x, planksY - dy);
        if (t !== B.AIR && t !== B.WATER) world.setRaw(x, planksY - dy, B.AIR);
      }
    }
    world.setRaw(spot - 8, planksY - 1, B.TORCH);
    world.setRaw(spot + 8, planksY - 1, B.TORCH);
    world.setRaw(spot + 5, planksY - 1, B.WORKBENCH);
    world.setRaw(spot + 7, planksY - 1, B.FURNACE);
    world.markRectDirty(spot - 11, planksY - 5, spot + 11, planksY + 1);
    const count = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < count; i++) {
      const type = NPC_TYPES[i % NPC_TYPES.length];
      npcs.push({
        x: spot - 6 + i * 5 + rng(),
        y: planksY - 2.85,
        type,
        name: NPC_NAMES[type],
        facing: rng() > 0.5,
        idleTimer: Math.floor(rng() * 300),
      });
    }
  }
  return npcs;
}

// ---------- helpers ----------

function crowded(tiles: Uint16Array, x: number, h: number): boolean {
  for (let k = -3; k <= 3; k++) {
    const i = (h - 1) * WORLD_W + x + k;
    if (i >= 0 && i < tiles.length && tiles[i] !== B.AIR) return true;
  }
  return false;
}

export function placeTree(world: World, rootX: number, rootY: number, type: 'oak' | 'pine' | 'beech', rng: () => number): void {
  const height = 10 + Math.floor(rng() * 8);
  let log = B.OAK_LOG, leaf = B.OAK_LEAVES;
  if (type === 'pine') { log = B.PINE_LOG; leaf = B.PINE_LEAVES; }
  else if (type === 'beech') { log = B.BEECH_LOG; leaf = B.BEECH_LEAVES; }

  for (let i = 1; i <= height; i++) {
    const y = rootY - i;
    if (y < 0) break;
    world.setRaw(rootX, y, log);
  }
  const crownY = rootY - height;
  if (type === 'pine') {
    let width = 1;
    for (let y = 0; y < 12; y++) {
      if (y % 2 === 0) width++;
      const ly = crownY + y;
      for (let lx = rootX - width; lx <= rootX + width; lx++) {
        if (world.get(lx, ly) === B.AIR) world.setRaw(lx, ly, leaf);
      }
    }
  } else if (type === 'oak') {
    for (let ox = -3; ox <= 3; ox++) {
      for (let oy = -3; oy <= 3; oy++) {
        if (Math.abs(ox) + Math.abs(oy) < 5 && world.get(rootX + ox, crownY + oy) === B.AIR) {
          world.setRaw(rootX + ox, crownY + oy, leaf);
        }
      }
    }
  } else {
    for (let oy = -2; oy <= 2; oy++) {
      for (let ox = -2; ox <= 2; ox++) {
        if (rng() > 0.2 && world.get(rootX + ox, crownY + oy) === B.AIR) {
          world.setRaw(rootX + ox, crownY + oy, leaf);
        }
      }
    }
  }
}

function placeJungleTree(world: World, x: number, y: number, rng: () => number): void {
  const height = 4 + Math.floor(rng() * 4);
  for (let i = 0; i < height && y - i - 1 >= 0; i++) world.setRaw(x, y - i - 1, B.JUNGLE_LOG);
  const leafY = y - height;
  for (let ly = leafY - 1; ly <= leafY + 2; ly++) {
    for (let lx = x - 2; lx <= x + 2; lx++) {
      if (world.get(lx, ly) === B.AIR && (Math.abs(lx - x) + Math.abs(ly - leafY) <= 2 || rng() > 0.3)) {
        world.setRaw(lx, ly, B.JUNGLE_LEAVES);
      }
    }
  }
  if (rng() > 0.7) {
    for (const bx of [x - 1, x, x + 1]) {
      if (world.get(bx, y) === B.GRASS && world.get(bx, y - 1) === B.AIR && rng() > 0.5) {
        const bh = 2 + Math.floor(rng() * 3);
        for (let by = y - 1; by >= y - bh && by >= 0; by--) world.setRaw(bx, by, B.BAMBOO);
      }
    }
  }
}

function carveLakes(world: World, heights: Int16Array, rng: () => number, count: number, rMin: number, rVar: number, dMin: number, dVar: number): void {
  for (let i = 0; i < count; i++) {
    const cx = Math.floor(rng() * (WORLD_W - 40)) + 20;
    const cy = heights[cx];
    const radius = rMin + Math.floor(rng() * rVar);
    const depth = dMin + Math.floor(rng() * dVar);
    let lowest = cy;
    for (let dx = -radius; dx <= radius; dx++) {
      const x = cx + dx;
      if (x >= 0 && x < WORLD_W && heights[x] < lowest) lowest = heights[x];
    }
    const surfY = lowest - depth;
    if (surfY < 5) continue;
    for (let dx = -radius; dx <= radius; dx++) {
      const x = cx + dx;
      if (x < 0 || x >= WORLD_W) continue;
      const dist = Math.sqrt(dx * dx * 0.8);
      if (dist > radius) continue;
      const depthFactor = 1 - dist / radius;
      const bottom = cy + Math.floor(depth * depthFactor * 0.8);
      const b0 = Math.max(bottom, surfY + 1);
      // water surface
      const cur = world.get(x, surfY);
      if (cur === B.GRASS || cur === B.DIRT || cur === B.SAND || cur === B.STONE || cur === B.AIR) {
        world.setRaw(x, surfY, B.WATER);
      }
      // sand bottom
      const cb = world.get(x, b0);
      if (cb === B.DIRT || cb === B.GRASS || cb === B.STONE) {
        world.setRaw(x, b0, B.SAND, B.SAND);
      }
      // clear between
      for (let d = surfY + 1; d < b0; d++) {
        const c = world.get(x, d);
        if (c === B.DIRT || c === B.GRASS || c === B.STONE || c === B.SAND) world.setRaw(x, d, B.AIR);
      }
    }
  }
}

function fillWaterPool(tiles: Uint16Array, startX: number, startY: number): void {
  const MAX_W = 12;
  let leftX = startX;
  while (leftX > 0 && leftX > startX - MAX_W) {
    if (tiles[startY * WORLD_W + leftX] !== B.AIR) break;
    if (tiles[(startY + 1) * WORLD_W + leftX] === B.AIR) return;
    leftX--;
  }
  let rightX = startX;
  while (rightX < WORLD_W && rightX < startX + MAX_W) {
    if (tiles[startY * WORLD_W + rightX] !== B.AIR) break;
    if (tiles[(startY + 1) * WORLD_W + rightX] === B.AIR) return;
    rightX++;
  }
  if (tiles[startY * WORLD_W + leftX] !== B.AIR && tiles[startY * WORLD_W + rightX] !== B.AIR) {
    for (let x = leftX + 1; x < rightX; x++) tiles[startY * WORLD_W + x] = B.WATER;
  }
}
