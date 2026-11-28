// Procedural pixel-art atlas. All tiles, item icons, mob sprites and the
// player sprite are painted once at load into a single canvas texture —
// replicating the original's per-tile fillRect detail (bevels, noise, ore
// speckles) at zero per-frame cost.
//
// Layout: 20px cells (16px art + 2px replicated-edge padding), 32 columns.
// The 4 variants of each block sit in consecutive cells so mip bleeding at
// far zoom stays same-type (invisible).

import * as THREE from 'three';
import { B } from './types';
import { BLOCK_COLORS } from './constants';

const ART = 16;
const CELL = 20;
const COLS = 32;
const PAD = 2;

type Painter = (ctx: CanvasRenderingContext2D, rand: () => number) => void;

// ---------- color helpers ----------
function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbStr(r: number, g: number, b: number, a = 1): string {
  return `rgba(${r | 0},${g | 0},${b | 0},${a})`;
}
function shade(hex: string, f: number, a = 1): string {
  const [r, g, b] = hexToRgb(hex);
  return rgbStr(Math.min(255, r * f), Math.min(255, g * f), Math.min(255, b * f), a);
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const px = (ctx: CanvasRenderingContext2D, x: number, y: number, c: string) => {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, 1, 1);
};

/** Generic stone/dirt-like base: color + noise + bevel. */
function noisyBase(ctx: CanvasRenderingContext2D, rand: () => number, color: string, noise = 0.14, bevel = true): void {
  const [r, g, b] = hexToRgb(color);
  for (let y = 0; y < ART; y++) {
    for (let x = 0; x < ART; x++) {
      const n = 1 + (rand() - 0.5) * 2 * noise;
      let f = n;
      if (bevel) {
        if (y === 0) f *= 1.22; else if (y === 1) f *= 1.1;
        if (y === ART - 1) f *= 0.72;
        if (x === 0) f *= 1.08; else if (x === ART - 1) f *= 0.85;
      }
      ctx.fillStyle = rgbStr(Math.min(255, r * f), Math.min(255, g * f), Math.min(255, b * f));
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

/** Ore stone base + colored speckle clusters. */
function oreTile(oreColor: string, sparkle = false): Painter {
  return (ctx, rand) => {
    noisyBase(ctx, rand, BLOCK_COLORS[B.STONE], 0.12);
    const clusters = 3 + Math.floor(rand() * 2);
    for (let c = 0; c < clusters; c++) {
      const cx = 2 + Math.floor(rand() * 11), cy = 2 + Math.floor(rand() * 11);
      const size = rand() > 0.6 ? 2 : 1;
      for (let dy = 0; dy < size; dy++) {
        for (let dx = 0; dx < size; dx++) {
          const f = 0.75 + rand() * 0.5;
          px(ctx, cx + dx, cy + dy, shade(oreColor, f));
          if (sparkle && rand() > 0.8) px(ctx, cx + dx, cy + dy, '#ffffff');
        }
      }
    }
  };
}

function grassTile(grassHex: string, dirtHex: string): Painter {
  return (ctx, rand) => {
    noisyBase(ctx, rand, dirtHex, 0.13);
    // grass cap with jagged edge
    for (let x = 0; x < ART; x++) {
      const depth = 3 + Math.floor(rand() * 3);
      for (let y = 0; y < depth; y++) {
        px(ctx, x, y, shade(grassHex, 0.8 + rand() * 0.45));
      }
      if (rand() > 0.7) px(ctx, x, depth, shade(grassHex, 0.7)); // hanging root
    }
    for (let y = 0; y < 2; y++) for (let x = 0; x < ART; x++) px(ctx, x, y, shade(grassHex, 1.25)); // bright top
  };
}

function logTile(barkHex: string): Painter {
  return (ctx, rand) => {
    noisyBase(ctx, rand, barkHex, 0.1);
    for (let x = 2; x < ART; x += 4) {
      for (let y = 0; y < ART; y++) {
        if (rand() > 0.25) px(ctx, x + (rand() > 0.8 ? 1 : 0), y, shade(barkHex, 0.7));
      }
    }
    for (let x = 0; x < ART; x++) px(ctx, x, 0, shade(barkHex, 1.3));
  };
}

function leavesTile(hex: string): Painter {
  return (ctx, rand) => {
    ctx.clearRect(0, 0, ART, ART);
    for (let y = 0; y < ART; y++) {
      for (let x = 0; x < ART; x++) {
        if (rand() > 0.05) {
          const f = 0.7 + rand() * 0.6;
          px(ctx, x, y, shade(hex, f));
        }
      }
    }
  };
}

function planksTile(): Painter {
  return (ctx, rand) => {
    noisyBase(ctx, rand, BLOCK_COLORS[B.PLANKS], 0.08);
    for (const y of [5, 10]) {
      for (let x = 0; x < ART; x++) px(ctx, x, y, shade(BLOCK_COLORS[B.PLANKS], 0.62));
      const seam = 3 + Math.floor(rand() * 10);
      for (let yy = y + 1; yy < y + 5 && yy < ART; yy++) px(ctx, seam, yy, shade(BLOCK_COLORS[B.PLANKS], 0.72));
    }
    for (let x = 0; x < ART; x++) px(ctx, x, 0, shade(BLOCK_COLORS[B.PLANKS], 1.25));
  };
}

function brickTile(hex: string, mortar: string): Painter {
  return (ctx, rand) => {
    for (let y = 0; y < ART; y++) for (let x = 0; x < ART; x++) px(ctx, x, y, shade(mortar, 0.9 + rand() * 0.15));
    const rows = [0, 4, 8, 12];
    for (let ri = 0; ri < rows.length; ri++) {
      const y = rows[ri];
      const offset = ri % 2 === 0 ? 0 : 4;
      for (let bx = -8; bx < ART; bx += 8) {
        for (let yy = 0; yy < 3; yy++) {
          for (let xx = 0; xx < 7; xx++) {
            const X = bx + offset + xx, Y = y + yy;
            if (X >= 0 && X < ART) px(ctx, X, Y, shade(hex, 0.85 + rand() * 0.3));
          }
        }
      }
    }
  };
}

function waterTile(): Painter {
  return (ctx, rand) => {
    const hex = BLOCK_COLORS[B.WATER];
    for (let y = 0; y < ART; y++) {
      for (let x = 0; x < ART; x++) {
        const wave = Math.sin((x + y * 2) * 0.8) * 0.08;
        px(ctx, x, y, shade(hex, 0.92 + wave + rand() * 0.06, 0.8));
      }
    }
    for (let x = 0; x < ART; x += 3) px(ctx, x, 1 + Math.floor(rand() * 3), rgbStr(255, 255, 255, 0.25));
  };
}

function torchTile(): Painter {
  return (ctx) => {
    ctx.clearRect(0, 0, ART, ART);
    // stick
    for (let y = 7; y < 15; y++) { px(ctx, 7, y, '#8d6e63'); px(ctx, 8, y, '#6d4c41'); }
    // flame
    px(ctx, 7, 3, '#ffeb3b'); px(ctx, 8, 3, '#ffeb3b');
    px(ctx, 6, 4, '#ff9800'); px(ctx, 7, 4, '#ffeb3b'); px(ctx, 8, 4, '#ffeb3b'); px(ctx, 9, 4, '#ff9800');
    px(ctx, 6, 5, '#ff6d00'); px(ctx, 7, 5, '#ff9800'); px(ctx, 8, 5, '#ff9800'); px(ctx, 9, 5, '#ff6d00');
    px(ctx, 7, 6, '#ff5722'); px(ctx, 8, 6, '#ff5722');
    px(ctx, 5, 4, rgbStr(255, 160, 0, 0.4)); px(ctx, 10, 4, rgbStr(255, 160, 0, 0.4));
  };
}

function mushroomTile(): Painter {
  return (ctx) => {
    ctx.clearRect(0, 0, ART, ART);
    for (let y = 9; y < 14; y++) { px(ctx, 7, y, '#efebe9'); px(ctx, 8, y, '#d7ccc8'); }
    for (let y = 5; y <= 9; y++) {
      const half = y === 5 ? 1 : y === 6 ? 3 : 4;
      for (let x = 8 - half; x <= 7 + half; x++) px(ctx, x, y, '#c62828');
    }
    px(ctx, 6, 6, '#ffcdd2'); px(ctx, 9, 7, '#ffcdd2'); px(ctx, 7, 5, '#e53935');
  };
}

function tulipTile(): Painter {
  return (ctx, rand) => {
    ctx.clearRect(0, 0, ART, ART);
    for (let y = 8; y < 15; y++) px(ctx, 8, y, '#2e7d32');
    px(ctx, 6, 10, '#2e7d32'); px(ctx, 7, 10, '#43a047'); px(ctx, 10, 11, '#2e7d32'); px(ctx, 9, 11, '#43a047');
    // glowing blossom
    for (let y = 3; y <= 7; y++) {
      const half = y <= 4 ? 1 : y <= 6 ? 2 : 1;
      for (let x = 8 - half; x <= 8 + half; x++) px(ctx, x, y, shade('#00e5ff', 0.8 + rand() * 0.4));
    }
    px(ctx, 8, 3, '#ffffff');
  };
}

function crystalTile(): Painter {
  return (ctx, rand) => {
    ctx.clearRect(0, 0, ART, ART);
    const hex = BLOCK_COLORS[B.CRYSTAL];
    // cluster of shards
    const shards = [[7, 15, 8, 4], [5, 15, 6, 7], [9, 15, 11, 6], [3, 15, 4, 10]];
    for (const [x0, y1, x1, y0] of shards) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0 - Math.floor((y - y0) / 4); x <= x1 + Math.floor((y - y0) / 4); x++) {
          if (x >= 0 && x < ART) px(ctx, x, y, shade(hex, 0.7 + rand() * 0.6));
        }
      }
    }
  };
}

function furnitureTile(kind: 'workbench' | 'table' | 'chair' | 'chest' | 'anvil' | 'alchemy' | 'spawner'): Painter {
  return (ctx, rand) => {
    const wood = '#795548';
    if (kind === 'workbench') {
      for (let y = 6; y < 15; y++) for (let x = 1; x < 15; x++) px(ctx, x, y, shade(wood, 0.8 + rand() * 0.4));
      for (let x = 1; x < 15; x++) px(ctx, x, 6, '#a1887f');
      px(ctx, 3, 9, '#5d4037'); px(ctx, 4, 9, '#5d4037'); px(ctx, 11, 9, '#5d4037'); px(ctx, 12, 9, '#5d4037');
    } else if (kind === 'table') {
      for (let x = 1; x < 15; x++) { px(ctx, x, 7, '#8d6e63'); px(ctx, x, 8, '#6d4c41'); }
      for (const x of [2, 13]) for (let y = 9; y < 15; y++) px(ctx, x, y, wood);
    } else if (kind === 'chair') {
      for (let x = 4; x < 12; x++) px(ctx, x, 8, '#8d6e63');
      for (let y = 3; y < 15; y++) px(ctx, 4, y, wood);
      for (let y = 9; y < 15; y++) px(ctx, 11, y, wood);
      for (let y = 3; y < 8; y++) px(ctx, 5, y, '#6d4c41');
    } else if (kind === 'chest') {
      const c = '#795548';
      for (let y = 4; y < 15; y++) for (let x = 1; x < 15; x++) px(ctx, x, y, shade(c, 0.85 + rand() * 0.3));
      for (let x = 1; x < 15; x++) px(ctx, x, 4, '#a1887f');
      for (let y = 4; y < 15; y++) { px(ctx, 1, y, '#5d4037'); px(ctx, 14, y, '#5d4037'); }
      for (let x = 1; x < 15; x++) px(ctx, x, 9, '#5d4037');
      px(ctx, 7, 8, '#ffca28'); px(ctx, 8, 8, '#ffca28'); px(ctx, 7, 9, '#ffb300'); px(ctx, 8, 9, '#ffb300');
    } else if (kind === 'anvil') {
      for (let x = 3; x < 13; x++) { px(ctx, x, 5, '#757575'); px(ctx, x, 6, '#616161'); px(ctx, x, 7, '#616161'); }
      for (let x = 6; x < 10; x++) for (let y = 8; y < 11; y++) px(ctx, x, y, '#424242');
      for (let x = 4; x < 12; x++) for (let y = 11; y < 14; y++) px(ctx, x, y, '#424242');
      px(ctx, 3, 5, '#9e9e9e');
    } else if (kind === 'alchemy') {
      for (let y = 8; y < 15; y++) for (let x = 1; x < 15; x++) px(ctx, x, y, shade(wood, 0.8 + rand() * 0.3));
      for (let x = 1; x < 15; x++) px(ctx, x, 8, '#512da8');
      // flask
      px(ctx, 7, 5, '#b39ddb'); px(ctx, 8, 5, '#b39ddb');
      for (let y = 6; y < 8; y++) for (let x = 5; x < 11; x++) px(ctx, x, y, '#7e57c2');
      px(ctx, 6, 6, '#b388ff'); px(ctx, 7, 7, '#e1bee7');
    } else { // spawner
      for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) px(ctx, x, y, shade('#251f38', 0.8 + rand() * 0.5));
      for (let x = 4; x < 12; x += 2) { px(ctx, x, 4, '#e040fb'); px(ctx, x + 1, 8, '#e040fb'); px(ctx, x, 11, '#aa00ff'); }
      px(ctx, 7, 7, '#f8bbd0'); px(ctx, 8, 7, '#f8bbd0');
    }
  };
}

function furnaceTile(lit = false): Painter {
  return (ctx, rand) => {
    noisyBase(ctx, rand, '#616161', 0.12);
    // opening
    for (let y = 8; y < 14; y++) for (let x = 4; x < 12; x++) px(ctx, x, y, '#263238');
    if (lit) {
      for (let y = 10; y < 14; y++) for (let x = 5; x < 11; x++) px(ctx, x, y, rand() > 0.5 ? '#ff9800' : '#ff5722');
      px(ctx, 6, 10, '#ffeb3b'); px(ctx, 9, 11, '#ffeb3b');
    }
    for (let x = 3; x < 13; x++) px(ctx, x, 7, '#455a64');
  };
}

function doorTile(open: boolean): Painter {
  return (ctx, rand) => {
    ctx.clearRect(0, 0, ART, ART);
    const c = '#3e2723';
    const x0 = open ? 11 : 3, x1 = open ? 15 : 12;
    for (let y = 0; y < 16; y++) for (let x = x0; x <= x1; x++) px(ctx, x, y, shade(c, 0.8 + rand() * 0.4));
    for (let y = 0; y < 16; y++) px(ctx, x0, y, '#5d4037');
    if (!open) { px(ctx, x0 + 1, 8, '#ffca28'); px(ctx, x0 + 2, 8, '#ffca28'); }
  };
}

function spikeTile(down: boolean): Painter {
  return (ctx, rand) => {
    ctx.clearRect(0, 0, ART, ART);
    const hex = '#616161';
    const tipY = down ? 15 : 0, baseY = down ? 0 : 15;
    for (let s = 0; s < 3; s++) {
      const cx = 2 + s * 5;
      for (let y = 0; y < 12; y++) {
        const width = Math.max(1, Math.floor((y / 12) * 4));
        const yy = down ? baseY + y : baseY - y;
        for (let x = cx + 2 - Math.ceil(width / 2); x <= cx + 2 + Math.floor(width / 2); x++) {
          if (x >= 0 && x < ART && yy >= 0 && yy < ART) px(ctx, x, yy, shade(hex, 0.8 + rand() * 0.35));
        }
      }
    }
    void tipY;
  };
}

function vineTile(): Painter {
  return (ctx, rand) => {
    ctx.clearRect(0, 0, ART, ART);
    const hex = '#33691e';
    for (let y = 0; y < 16; y++) {
      px(ctx, 7 + (rand() > 0.8 ? 1 : 0), y, shade(hex, 0.8 + rand() * 0.4));
      if (rand() > 0.7) px(ctx, 6, y, '#558b2f');
      if (rand() > 0.7) px(ctx, 9, y, '#558b2f');
    }
  };
}

function lavaTile(): Painter {
  return (ctx, rand) => {
    const hex = '#ff5722';
    for (let y = 0; y < ART; y++) {
      for (let x = 0; x < ART; x++) {
        const f = 0.85 + rand() * 0.3 + Math.sin((x * 0.9 + y * 1.7)) * 0.08;
        px(ctx, x, y, shade(hex, Math.max(0.7, f)));
      }
    }
    for (let i = 0; i < 5; i++) {
      const x = Math.floor(rand() * 14), y = Math.floor(rand() * 14);
      px(ctx, x, y, '#ffc107'); px(ctx, x + 1, y, '#ff9800');
    }
  };
}

// ---------- registry ----------
function painters(): Record<number, Painter> {
  const C = BLOCK_COLORS;
  const P: Record<number, Painter> = {};
  const plain = (id: number, noise = 0.13) => { P[id] = (ctx, rand) => noisyBase(ctx, rand, C[id], noise); };

  plain(B.DIRT, 0.14);
  P[B.GRASS] = grassTile(C[B.GRASS], C[B.DIRT]);
  plain(B.STONE, 0.11);
  P[B.COAL_ORE] = oreTile('#212121');
  P[B.IRON_ORE] = oreTile('#b0bec5');
  P[B.GOLD_ORE] = oreTile('#ffab00', true);
  P[B.MITHRIL_ORE] = oreTile('#00bfa5', true);
  P[B.ADAMANTITE_ORE] = oreTile('#7b1fa2', true);
  P[B.DIAMOND_ORE] = oreTile('#00e5ff', true);
  P[B.PLATINUM_ORE] = oreTile('#e5e5e5', true);
  P[B.OAK_LOG] = logTile('#4e342e');
  P[B.PINE_LOG] = logTile('#3e2723');
  P[B.BEECH_LOG] = logTile('#6d4c41');
  P[B.JUNGLE_LOG] = logTile('#5d4037');
  P[B.OAK_LEAVES] = leavesTile('#1b5e20');
  P[B.PINE_LEAVES] = leavesTile('#004d40');
  P[B.BEECH_LEAVES] = leavesTile('#388e3c');
  P[B.JUNGLE_LEAVES] = leavesTile('#2e7d32');
  plain(B.SAND, 0.09);
  plain(B.SNOW_BLOCK, 0.05);
  P[B.ICE] = (ctx, rand) => {
    noisyBase(ctx, rand, '#e0f7fa', 0.05);
    px(ctx, 3, 4, '#ffffff'); px(ctx, 4, 5, '#ffffff'); px(ctx, 11, 10, '#b2ebf2');
    for (let i = 0; i < 4; i++) px(ctx, 2 + i, 3 + i, rgbStr(255, 255, 255, 0.5));
  };
  P[B.BEDROCK] = (ctx, rand) => noisyBase(ctx, rand, '#0a0a0a', 0.35, false);
  P[B.PLANKS] = planksTile();
  P[B.BRICK] = brickTile('#5d4037', '#8d8d8d');
  P[B.DUNGEON_BRICK] = brickTile('#37474f', '#263238');
  P[B.TORCH] = torchTile();
  P[B.SAPLING] = (ctx, rand) => {
    ctx.clearRect(0, 0, ART, ART);
    px(ctx, 8, 15, '#5d4037');
    for (let y = 10; y < 15; y++) px(ctx, 8, y, '#66bb6a');
    px(ctx, 6, 9, '#66bb6a'); px(ctx, 7, 10, '#43a047'); px(ctx, 10, 9, '#66bb6a'); px(ctx, 9, 10, '#43a047');
    px(ctx, 8, 8, '#81c784'); void rand;
  };
  P[B.WORKBENCH] = furnitureTile('workbench');
  P[B.TABLE] = furnitureTile('table');
  P[B.CHAIR] = furnitureTile('chair');
  P[B.CHEST] = furnitureTile('chest');
  P[B.DUNGEON_CHEST] = (ctx, rand) => {
    furnitureTile('chest')(ctx, rand);
    for (let y = 4; y < 15; y++) { px(ctx, 1, y, '#ffd700'); px(ctx, 14, y, '#b8860b'); }
    px(ctx, 7, 5, '#00e5ff'); px(ctx, 8, 5, '#00e5ff');
  };
  P[B.DUNGEON_SPAWNER] = furnitureTile('spawner');
  P[B.CANDLE] = (ctx) => {
    ctx.clearRect(0, 0, ART, ART);
    for (let x = 5; x < 11; x++) for (let y = 11; y < 15; y++) px(ctx, x, y, '#b8860b');
    for (let x = 5; x < 11; x++) px(ctx, x, 11, '#ffd54f');
    px(ctx, 7, 8, '#fff59d'); px(ctx, 8, 8, '#fff59d');
    px(ctx, 6, 9, '#ffc107'); px(ctx, 7, 9, '#ffeb3b'); px(ctx, 8, 9, '#ffeb3b'); px(ctx, 9, 9, '#ffc107');
    px(ctx, 7, 10, '#ff6d00'); px(ctx, 8, 10, '#ff6d00');
  };
  P[B.DOOR_CLOSED] = doorTile(false);
  P[B.DOOR_OPEN] = doorTile(true);
  P[B.BED] = (ctx) => {
    // wooden frame + red blanket + white pillow (side view, fills the cell)
    ctx.clearRect(0, 0, ART, ART);
    const R = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    R(1, 10, 14, 4, '#4e342e');            // base frame
    R(1, 3, 2, 11, '#4e342e');             // headboard
    R(2, 9, 12, 3, '#c62828');             // blanket
    R(2, 9, 12, 1, '#e53935');             // blanket highlight
    R(2, 7, 4, 2, '#eceff1');              // pillow
    R(1, 14, 1, 1, '#3e2723'); R(14, 14, 1, 1, '#3e2723');  // feet
  };
  P[B.WATER] = waterTile();
  P[B.VINE] = vineTile();
  P[B.MUSHROOM] = mushroomTile();
  P[B.GLOW_TULIP] = tulipTile();
  P[B.STALACTITE] = spikeTile(true);
  P[B.STALAGMITE] = spikeTile(false);
  P[B.CRYSTAL] = crystalTile();
  P[B.FOSSIL] = (ctx, rand) => {
    noisyBase(ctx, rand, C[B.STONE], 0.11);
    // rib cage
    for (let x = 3; x < 13; x++) px(ctx, x, 8, '#efebe9');
    for (const x of [3, 6, 9, 12]) for (let y = 5; y < 12; y++) px(ctx, x, y, '#d7ccc8');
  };
  P[B.ALCHEMY_TABLE] = furnitureTile('alchemy');
  P[B.ANVIL] = furnitureTile('anvil');
  P[B.FURNACE] = furnaceTile(false);
  P[B.OBSIDIAN] = (ctx, rand) => {
    noisyBase(ctx, rand, '#1a1a2e', 0.18);
    px(ctx, 5, 3, '#5c6bc0'); px(ctx, 10, 11, '#5c6bc0'); px(ctx, 3, 12, '#3949ab');
  };
  P[B.GLASS] = (ctx) => {
    ctx.clearRect(0, 0, ART, ART);
    ctx.fillStyle = rgbStr(179, 229, 252, 0.22);
    ctx.fillRect(0, 0, ART, ART);
    ctx.fillStyle = rgbStr(179, 229, 252, 0.75);
    ctx.fillRect(0, 0, ART, 1); ctx.fillRect(0, ART - 1, ART, 1);
    ctx.fillRect(0, 0, 1, ART); ctx.fillRect(ART - 1, 0, 1, ART);
    px(ctx, 3, 3, rgbStr(255, 255, 255, 0.6)); px(ctx, 4, 4, rgbStr(255, 255, 255, 0.6)); px(ctx, 5, 5, rgbStr(255, 255, 255, 0.4));
  };
  P[B.CACTUS] = (ctx, rand) => {
    ctx.clearRect(0, 0, ART, ART);
    for (let y = 0; y < 16; y++) for (let x = 5; x < 11; x++) px(ctx, x, y, shade('#2e7d32', 0.85 + rand() * 0.3));
    for (let y = 1; y < 16; y += 3) { px(ctx, 4, y, '#1b5e20'); px(ctx, 11, y + 1, '#1b5e20'); }
    px(ctx, 7, 3, '#cddc39'); px(ctx, 8, 9, '#cddc39');
  };
  P[B.CORAL] = (ctx, rand) => {
    ctx.clearRect(0, 0, ART, ART);
    for (let i = 0; i < 4; i++) {
      const x = 2 + i * 4;
      for (let y = 15; y > 4 + rand() * 5; y--) px(ctx, x, y, shade('#ff6d88', 0.8 + rand() * 0.4));
      px(ctx, x, 5, '#ffd166');
    }
  };
  plain(B.HELLSTONE, 0.16);
  plain(B.SOUL_SAND, 0.12);
  P[B.LAVA] = lavaTile();
  P[B.BAMBOO] = (ctx, rand) => {
    ctx.clearRect(0, 0, ART, ART);
    for (let y = 0; y < 16; y++) {
      px(ctx, 7, y, shade('#9ccc65', 0.9 + rand() * 0.2));
      px(ctx, 8, y, shade('#7cb342', 0.9 + rand() * 0.2));
      if (y % 4 === 0) { px(ctx, 6, y, '#689f38'); px(ctx, 9, y, '#689f38'); }
    }
  };
  // solid white cell (particles, selection overlay); referenced as id -1
  P[-1] = (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, ART, ART);
  };
  // farmland: tilled dark soil rows
  P[B.FARMLAND] = (ctx, rand) => {
    noisyBase(ctx, rand, '#5a3d26', 0.1);
    for (const y of [4, 8, 12]) {
      for (let x = 0; x < ART; x++) px(ctx, x, y, shade('#3e2a1a', 0.9 + rand() * 0.2));
    }
    for (const y of [2, 6, 10, 14]) {
      for (let x = 0; x < ART; x++) if (rand() > 0.7) px(ctx, x, y, shade('#6d4c33', 1));
    }
  };
  return P;
}

// ---------- item icon painters ----------
function toolIcon(kind: 'pickaxe' | 'axe' | 'sword' | 'hoe' | 'rod', color: string): Painter {
  return (ctx) => {
    ctx.clearRect(0, 0, ART, ART);
    // handle
    for (let i = 0; i < 9; i++) px(ctx, 4 + i, 14 - i, '#8d6e63');
    if (kind === 'pickaxe') {
      for (let x = 3; x < 13; x++) px(ctx, x, 3 - Math.abs(x - 8) > -1 ? 2 + Math.floor(Math.abs(x - 8) * 0.4) : 2, color);
      px(ctx, 3, 3, color); px(ctx, 4, 2, color); px(ctx, 5, 2, color); px(ctx, 6, 2, color); px(ctx, 7, 1, color); px(ctx, 8, 1, color); px(ctx, 9, 2, color); px(ctx, 10, 2, color); px(ctx, 11, 2, color); px(ctx, 12, 3, color);
      px(ctx, 4, 3, '#ffffff'); px(ctx, 7, 2, '#ffffff');
    } else if (kind === 'axe') {
      for (let y = 1; y < 7; y++) for (let x = 8; x < 13; x++) {
        if ((x - 8) + Math.abs(y - 3.5) < 6) px(ctx, x, y, color);
      }
      px(ctx, 9, 2, '#ffffff');
    } else if (kind === 'sword') {
      for (let i = 0; i < 10; i++) { px(ctx, 11 - i, 3 + i, color); px(ctx, 10 - i, 3 + i, color); }
      px(ctx, 11, 3, '#ffffff'); px(ctx, 10, 4, '#ffffff');
      px(ctx, 3, 12, '#8d6e63'); px(ctx, 4, 13, '#8d6e63'); px(ctx, 5, 12, '#8d6e63'); px(ctx, 4, 11, '#8d6e63');
    } else if (kind === 'hoe') {
      // blade across the top of the handle
      for (let x = 3; x < 10; x++) px(ctx, x + 1, 3, color);
      px(ctx, 3, 4, color); px(ctx, 3, 5, shade(color, 0.75));
      px(ctx, 5, 2, shade(color, 1.3));
    } else { // fishing rod
      for (let i = 0; i < 11; i++) px(ctx, 3 + Math.floor(i * 0.9), 13 - i, color);
      // line + hook
      for (let y = 2; y < 8; y++) px(ctx, 12, y, '#cfd8dc');
      px(ctx, 12, 8, '#78909c'); px(ctx, 13, 9, '#78909c');
      px(ctx, 3, 13, '#5d4037');
    }
  };
}

function pouchIcon(color: string): Painter {
  return (ctx, rand) => {
    ctx.clearRect(0, 0, ART, ART);
    // small burlap pouch with seeds
    for (let y = 7; y < 14; y++) {
      for (let x = 4; x < 12; x++) {
        const taper = y < 9 ? 1 : 0;
        if (x > 3 + taper && x < 12 - taper) px(ctx, x, y, shade('#c8a165', 0.85 + rand() * 0.3));
      }
    }
    px(ctx, 7, 7, '#8d6e63'); px(ctx, 8, 7, '#8d6e63');
    px(ctx, 6, 8, color); px(ctx, 8, 9, color); px(ctx, 9, 8, color); px(ctx, 7, 10, color);
  };
}

function wheatIcon(): Painter {
  return (ctx) => {
    ctx.clearRect(0, 0, ART, ART);
    for (const sx of [5, 8, 11]) {
      for (let y = 6; y < 15; y++) px(ctx, sx, y, '#c9a227');
      R2(ctx, sx - 1, 3, 3, 4, '#e6c229');
      px(ctx, sx, 2, '#f2d449');
    }
  };
}

function carrotIcon(): Painter {
  return (ctx) => {
    ctx.clearRect(0, 0, ART, ART);
    for (let i = 0; i < 7; i++) { px(ctx, 6 + Math.floor(i / 3), 6 + i, '#ff8c42'); px(ctx, 7 + Math.floor(i / 3), 6 + i, '#e65100'); }
    for (let y = 2; y < 7; y++) { px(ctx, 5, y, '#4caf50'); px(ctx, 7, y, '#2e7d32'); px(ctx, 9, y + 1, '#4caf50'); }
  };
}

function potatoIcon(): Painter {
  return (ctx, rand) => {
    ctx.clearRect(0, 0, ART, ART);
    for (let y = 6; y < 14; y++) for (let x = 4; x < 12; x++) {
      if (Math.hypot(x - 7.5, y - 9.5) < 4.2) px(ctx, x, y, shade('#d9b380', 0.85 + rand() * 0.3));
    }
    px(ctx, 6, 8, '#a1887f'); px(ctx, 9, 10, '#a1887f'); px(ctx, 8, 12, '#a1887f');
    for (let y = 3; y < 6; y++) px(ctx, 7, y, '#4caf50');
    px(ctx, 6, 4, '#2e7d32'); px(ctx, 9, 5, '#2e7d32');
  };
}

function fishIcon(color: string, stripes = false): Painter {
  return (ctx) => {
    ctx.clearRect(0, 0, ART, ART);
    // body + tail
    for (let y = 6; y < 11; y++) {
      const half = y === 8 ? 5 : y === 7 || y === 9 ? 4 : 3;
      for (let x = 8 - half; x <= 7 + half; x++) px(ctx, x, y, color);
    }
    for (let i = 0; i < 3; i++) px(ctx, 3 - i === 3 ? 3 : 3 - i + 1, 8, color); // tail base
    for (let y = 7; y < 10; y++) px(ctx, 3, y, shade(color, 0.7));
    px(ctx, 2, 8, shade(color, 0.6));
    // eye + fin
    px(ctx, 11, 8, '#ffffff'); px(ctx, 12, 8, '#12313f');
    px(ctx, 8, 6, shade(color, 0.8)); px(ctx, 9, 6, shade(color, 0.8));
    if (stripes) { px(ctx, 6, 8, '#ffffff'); px(ctx, 9, 8, '#ffffff'); px(ctx, 10, 7, '#ffffff'); }
  };
}

function R2(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: string): void {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, w, h);
}

function armorIcon(slot: 'head' | 'body' | 'legs', color: string): Painter {
  return (ctx) => {
    ctx.clearRect(0, 0, ART, ART);
    if (slot === 'head') {
      for (let y = 3; y < 11; y++) for (let x = 4; x < 12; x++) px(ctx, x, y, color);
      for (let x = 5; x < 11; x++) px(ctx, x, 3, '#ffffff');
      px(ctx, 6, 7, '#263238'); px(ctx, 9, 7, '#263238');
    } else if (slot === 'body') {
      for (let y = 3; y < 13; y++) for (let x = 4; x < 12; x++) {
        if (!(y > 4 && y < 10 && (x < 5 || x > 10))) px(ctx, x, y, color);
      }
      for (let x = 3; x < 6; x++) px(ctx, x, 4, color);
      for (let x = 10; x < 13; x++) px(ctx, x, 4, color);
      for (let x = 4; x < 12; x++) px(ctx, x, 3, '#ffffff');
    } else {
      for (let y = 3; y < 14; y++) for (let x = 4; x < 12; x++) {
        if (!(y > 6 && x > 6 && x < 9)) px(ctx, x, y, color);
      }
      for (let x = 4; x < 12; x++) px(ctx, x, 3, '#ffffff');
    }
  };
}

function ingotIcon(color: string): Painter {
  return (ctx) => {
    ctx.clearRect(0, 0, ART, ART);
    for (let y = 6; y < 11; y++) {
      for (let x = 3 + (10 - y); x < 13; x++) px(ctx, x, y, color);
    }
    for (let x = 6; x < 12; x++) px(ctx, x, 6, '#ffffff');
  };
}

function potionIcon(color: string): Painter {
  return (ctx) => {
    ctx.clearRect(0, 0, ART, ART);
    for (let y = 2; y < 5; y++) px(ctx, 7, y, '#b0bec5');
    for (let y = 5; y < 13; y++) for (let x = 4; x < 12; x++) {
      const inside = y > 6 && x > 4 && x < 11;
      px(ctx, x, y, inside ? color : rgbStr(176, 190, 197, 0.8));
    }
    px(ctx, 6, 12, rgbStr(255, 255, 255, 0.5));
    px(ctx, 5, 7, rgbStr(255, 255, 255, 0.7));
  };
}

function gemIcon(color: string): Painter {
  return (ctx) => {
    ctx.clearRect(0, 0, ART, ART);
    const cx = 7, cy = 8;
    for (let y = -4; y <= 4; y++) {
      const half = y < 0 ? y + 5 : 5 - y;
      for (let x = -half; x <= half; x++) {
        px(ctx, cx + x, cy + y, shade(color, 0.75 + Math.abs(x) * 0.12 + Math.abs(y) * 0.08));
      }
    }
    px(ctx, cx - 2, cy - 2, '#ffffff'); px(ctx, cx - 1, cy - 3, '#ffffff');
  };
}

function blobIcon(color: string, dots = false): Painter {
  return (ctx, rand) => {
    ctx.clearRect(0, 0, ART, ART);
    for (let y = 5; y < 14; y++) for (let x = 3; x < 13; x++) {
      if (Math.hypot(x - 7.5, y - 9) < 5) px(ctx, x, y, shade(color, 0.8 + rand() * 0.35));
    }
    if (dots) { px(ctx, 6, 8, '#ffffff'); px(ctx, 9, 10, '#ffffff'); px(ctx, 5, 11, '#ffffff'); }
  };
}

function boneIcon(): Painter {
  return (ctx) => {
    ctx.clearRect(0, 0, ART, ART);
    for (let i = 0; i < 9; i++) px(ctx, 4 + i, 11 - i, '#efebe9');
    for (const [x, y] of [[3, 12], [4, 13], [5, 12], [3, 10], [5, 10], [11, 4], [13, 4], [12, 5], [12, 3], [13, 2]]) px(ctx, x, y, '#d7ccc8');
  };
}

// ---------- mob & player sprites (24x32 art) ----------
const MOW = 24, MOH = 32;
type MobPainter = (ctx: CanvasRenderingContext2D) => void;

function mobPainters(): Record<string, MobPainter> {
  const m: Record<string, MobPainter> = {};
  m.firefly = (ctx) => {
    ctx.fillStyle = rgbStr(255, 235, 59, 0.35);
    ctx.beginPath(); ctx.arc(12, 16, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffee58';
    ctx.beginPath(); ctx.arc(12, 16, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fffde7';
    ctx.beginPath(); ctx.arc(12, 16, 1.5, 0, Math.PI * 2); ctx.fill();
  };
  m.rabbit = (ctx) => {
    ctx.fillStyle = '#eceff1';
    ctx.fillRect(6, 14, 11, 9); // body
    ctx.fillRect(13, 9, 6, 6);  // head
    ctx.fillRect(14, 3, 2, 6); ctx.fillRect(17, 3, 2, 6); // ears
    ctx.fillStyle = '#ffb74d'; ctx.fillRect(18, 11, 2, 1);
    ctx.fillStyle = '#263238'; ctx.fillRect(17, 11, 1, 1); // eye
    ctx.fillStyle = '#b0bec5'; ctx.fillRect(6, 21, 2, 2); ctx.fillRect(14, 21, 2, 2);
    ctx.fillStyle = '#fff'; ctx.fillRect(5, 16, 2, 2); // tail
  };
  m.wolf = (ctx) => {
    ctx.fillStyle = '#78909c';
    ctx.fillRect(4, 14, 14, 8); // body
    ctx.fillRect(15, 9, 7, 7);  // head
    ctx.fillStyle = '#546e7a';
    ctx.fillRect(15, 5, 2, 4); ctx.fillRect(19, 5, 2, 4); // ears
    ctx.fillRect(21, 12, 2, 3); // snout
    ctx.fillStyle = '#ff5252'; ctx.fillRect(17, 11, 1, 1); // eye
    ctx.fillStyle = '#607d8b';
    ctx.fillRect(5, 22, 3, 3); ctx.fillRect(14, 22, 3, 3); // legs
    ctx.fillRect(1, 13, 3, 3); // tail
  };
  m.frostwolf = (ctx) => {
    // icy snow-biome wolf: pale coat, frost-blue eyes and breath streaks
    ctx.fillStyle = '#cfd8dc';
    ctx.fillRect(4, 14, 14, 8); // body
    ctx.fillRect(15, 9, 7, 7);  // head
    ctx.fillStyle = '#90a4ae';
    ctx.fillRect(15, 5, 2, 4); ctx.fillRect(19, 5, 2, 4); // ears
    ctx.fillRect(21, 12, 2, 3); // snout
    ctx.fillStyle = '#40c4ff'; ctx.fillRect(17, 11, 1, 1); // eye
    ctx.fillStyle = '#b0bec5';
    ctx.fillRect(5, 22, 3, 3); ctx.fillRect(14, 22, 3, 3); // legs
    ctx.fillRect(1, 13, 3, 3); // tail
    // back frost ridge
    ctx.fillStyle = '#e1f5fe';
    ctx.fillRect(6, 13, 3, 1); ctx.fillRect(11, 13, 3, 1);
    // frost breath
    ctx.fillStyle = rgbStr(185, 246, 255, 0.7);
    ctx.fillRect(23, 13, 1, 1); ctx.fillRect(22, 14, 1, 1);
  };
  m.bat = (ctx) => {
    ctx.fillStyle = '#4527a0';
    ctx.fillRect(9, 12, 6, 7); // body
    ctx.beginPath();
    ctx.moveTo(9, 13); ctx.lineTo(1, 10); ctx.lineTo(4, 16); ctx.lineTo(0, 19); ctx.lineTo(9, 19);
    ctx.moveTo(15, 13); ctx.lineTo(23, 10); ctx.lineTo(20, 16); ctx.lineTo(24, 19); ctx.lineTo(15, 19);
    ctx.fill();
    ctx.fillStyle = '#311b92'; ctx.fillRect(10, 9, 4, 4); // head
    ctx.fillStyle = '#ff5252'; ctx.fillRect(10, 10, 1, 1); ctx.fillRect(13, 10, 1, 1);
  };
  m.snail = (ctx) => {
    ctx.fillStyle = '#8d6e63';
    ctx.fillRect(4, 20, 16, 4); // foot
    ctx.fillRect(18, 16, 2, 5); ctx.fillRect(20, 12, 2, 6); // eye stalks
    ctx.fillStyle = '#fff'; ctx.fillRect(19, 11, 2, 2);
    ctx.fillStyle = '#263238'; ctx.fillRect(20, 11, 1, 1);
    ctx.fillStyle = '#a1887f';
    ctx.beginPath(); ctx.arc(10, 16, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#795548';
    ctx.beginPath(); ctx.arc(10, 16, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a1887f';
    ctx.beginPath(); ctx.arc(10, 16, 2, 0, Math.PI * 2); ctx.fill();
  };
  m.crab = (ctx) => {
    ctx.fillStyle = '#e53935';
    ctx.beginPath(); ctx.ellipse(12, 17, 7, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(5, 12, 4, 4); ctx.fillRect(15, 12, 4, 4); // claws
    ctx.fillStyle = '#b71c1c'; ctx.fillRect(4, 11, 3, 3); ctx.fillRect(17, 11, 3, 3);
    ctx.fillStyle = '#263238'; ctx.fillRect(10, 14, 1, 1); ctx.fillRect(13, 14, 1, 1);
    ctx.fillStyle = '#e53935';
    ctx.fillRect(7, 21, 2, 3); ctx.fillRect(15, 21, 2, 3);
    ctx.fillRect(5, 20, 2, 2); ctx.fillRect(17, 20, 2, 2);
  };
  m.beetle = (ctx) => {
    ctx.fillStyle = '#3e2723';
    ctx.beginPath(); ctx.ellipse(12, 17, 8, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#bf360c';
    ctx.beginPath(); ctx.ellipse(12, 15, 6, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff7043';
    ctx.fillRect(8, 13, 2, 4); ctx.fillRect(14, 13, 2, 4);
    ctx.fillStyle = '#3e2723';
    ctx.fillRect(6, 22, 2, 3); ctx.fillRect(16, 22, 2, 3);
    ctx.fillRect(4, 18, 3, 2); ctx.fillRect(17, 18, 3, 2);
    ctx.fillStyle = '#ffca28'; ctx.fillRect(10, 11, 1, 1); ctx.fillRect(13, 11, 1, 1);
  };
  m.spider = (ctx) => {
    ctx.fillStyle = '#212121';
    ctx.beginPath(); ctx.ellipse(12, 17, 5, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(10, 11, 4, 4); // head
    // legs
    ctx.strokeStyle = '#212121'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const y = 13 + i * 2.5;
      ctx.moveTo(8, y); ctx.lineTo(2, y - 3 + i);
      ctx.moveTo(16, y); ctx.lineTo(22, y - 3 + i);
    }
    ctx.stroke();
    ctx.fillStyle = '#ff5252';
    ctx.fillRect(10, 12, 1, 1); ctx.fillRect(13, 12, 1, 1);
  };
  m.skeleton = (ctx) => {
    ctx.fillStyle = '#eceff1';
    ctx.fillRect(9, 3, 7, 6);   // skull
    ctx.fillRect(8, 9, 9, 2);   // jaw
    ctx.fillRect(11, 11, 3, 6); // spine
    ctx.fillRect(7, 13, 11, 2); // ribs
    ctx.fillRect(9, 18, 3, 8); ctx.fillRect(13, 18, 3, 8); // legs
    ctx.fillRect(5, 12, 3, 8); ctx.fillRect(17, 12, 3, 8); // arms
    ctx.fillStyle = '#263238';
    ctx.fillRect(10, 5, 2, 2); ctx.fillRect(14, 5, 2, 2);
  };
  m.zombie = (ctx) => {
    ctx.fillStyle = '#388e3c';
    ctx.fillRect(8, 10, 9, 10); // torso
    ctx.fillRect(9, 3, 7, 7);   // head
    ctx.fillStyle = '#2e7d32';
    ctx.fillRect(8, 19, 3, 9); ctx.fillRect(14, 19, 3, 9); // legs
    ctx.fillRect(5, 11, 3, 8); ctx.fillRect(17, 10, 3, 8); // arms (reaching)
    ctx.fillStyle = '#263238';
    ctx.fillRect(10, 5, 2, 2); ctx.fillRect(13, 5, 2, 2);
    ctx.fillStyle = '#1b5e20'; ctx.fillRect(9, 10, 7, 1);
  };
  m.slime = (ctx) => {
    ctx.fillStyle = rgbStr(124, 179, 66, 0.75);
    ctx.beginPath();
    ctx.moveTo(4, 24);
    ctx.quadraticCurveTo(4, 8, 12, 8);
    ctx.quadraticCurveTo(20, 8, 20, 24);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1b5e20';
    ctx.fillRect(9, 15, 2, 2); ctx.fillRect(14, 15, 2, 2);
    ctx.fillStyle = rgbStr(255, 255, 255, 0.5);
    ctx.fillRect(6, 11, 3, 3);
  };
  m.wisp = (ctx) => {
    // luminous cave spirit: layered cyan orb with drifting tail wisps
    ctx.fillStyle = rgbStr(128, 222, 234, 0.3);
    ctx.beginPath(); ctx.arc(12, 15, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = rgbStr(77, 208, 225, 0.55);
    ctx.beginPath(); ctx.arc(12, 15, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#18ffff';
    ctx.beginPath(); ctx.arc(12, 14, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e0f7fa';
    ctx.beginPath(); ctx.arc(11, 13, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = rgbStr(77, 208, 225, 0.5);
    ctx.beginPath(); ctx.arc(5, 21, 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(19, 22, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(17, 7, 1.5, 0, Math.PI * 2); ctx.fill();
    // eyes
    ctx.fillStyle = '#263238';
    ctx.fillRect(10, 13, 1, 1); ctx.fillRect(13, 13, 1, 1);
  };
  m.gargoyle = (ctx) => {
    // winged stone demon of the nether
    ctx.fillStyle = '#5d4037';
    ctx.beginPath();
    ctx.moveTo(8, 14); ctx.lineTo(0, 9); ctx.lineTo(3, 16); ctx.lineTo(0, 21); ctx.lineTo(9, 20);
    ctx.moveTo(16, 14); ctx.lineTo(24, 9); ctx.lineTo(21, 16); ctx.lineTo(24, 21); ctx.lineTo(15, 20);
    ctx.fill();
    ctx.fillStyle = '#757575';
    ctx.fillRect(8, 13, 8, 8);  // torso
    ctx.fillRect(9, 8, 6, 5);   // head
    ctx.fillStyle = '#616161';
    ctx.fillRect(8, 18, 3, 5); ctx.fillRect(13, 18, 3, 5); // legs
    ctx.fillRect(5, 14, 3, 6); ctx.fillRect(16, 14, 3, 6); // arms
    ctx.fillStyle = '#424242';
    ctx.fillRect(8, 5, 2, 3); ctx.fillRect(14, 5, 2, 3);   // horns
    ctx.fillStyle = '#ff5252';
    ctx.fillRect(10, 10, 2, 1); ctx.fillRect(12, 10, 2, 1); // eyes
    ctx.fillStyle = '#3e2723';
    ctx.fillRect(10, 12, 4, 1);                             // mouth
  };
  return m;
}

function playerSprite(ctx: CanvasRenderingContext2D): void {
  drawPlayerFrame(ctx, 0);
}

// ---------- detailed player character (24x48, facing right) ----------
const PLAYER_OUTLINE = '#161009';
const PLAYER_SKIN = '#f6c391';
const PLAYER_SKIN_SH = '#d9a066';
const PLAYER_HAIR = '#5d3a1a';
const PLAYER_HAIR_HI = '#7d5127';
const PLAYER_SHIRT = '#2e6fbe';
const PLAYER_SHIRT_HI = '#5191d8';
const PLAYER_SHIRT_SH = '#21588f';
const PLAYER_SHIRT_BK = '#1b4a7c';
const PLAYER_BELT = '#4a3222';
const PLAYER_BUCKLE = '#f2c14e';
const PLAYER_PANTS = '#47517e';
const PLAYER_PANTS_SH = '#343c60';
const PLAYER_BOOT = '#6b4a2a';
const PLAYER_BOOT_SH = '#4a3018';

const PLAYER_POSES: { backDx: number; frontDx: number; backDy: number; frontDy: number }[] = [
  { backDx: 0, frontDx: 0, backDy: 0, frontDy: 0 },    // idle
  { backDx: -3, frontDx: 3, backDy: 1, frontDy: -1 },  // walk A
  { backDx: 2, frontDx: -2, backDy: -1, frontDy: 1 },  // walk B
];

function drawPlayerFrame(ctx: CanvasRenderingContext2D, frame: number): void {
  ctx.clearRect(0, 0, 24, 48);
  const R = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  // outlined rect: 1px dark border around the part (union outline where parts meet)
  const OR = (x: number, y: number, w: number, h: number, c: string) => {
    R(x - 1, y - 1, w + 2, h + 2, PLAYER_OUTLINE);
    R(x, y, w, h, c);
  };
  const P = PLAYER_POSES[frame % 3];

  // back arm (darker sleeve, behind torso)
  OR(2, 16 + P.backDy, 4, 12, PLAYER_SHIRT_BK);
  OR(2, 27 + P.backDy, 4, 4, PLAYER_SKIN_SH);
  // back leg
  OR(7 + P.backDx, 31, 5, 11, PLAYER_PANTS_SH);
  OR(6 + P.backDx, 41, 7, 4, PLAYER_BOOT_SH);
  // front leg
  OR(12 + P.frontDx, 31, 5, 11, PLAYER_PANTS);
  OR(12 + P.frontDx, 41, 7, 4, PLAYER_BOOT);
  R(12 + P.frontDx, 44, 7, 1, PLAYER_OUTLINE);       // sole line
  // torso: shirt with highlight + shade, belt with buckle
  OR(6, 15, 12, 14, PLAYER_SHIRT);
  R(6, 15, 12, 2, PLAYER_SHIRT_HI);
  R(6, 25, 12, 4, PLAYER_SHIRT_SH);
  OR(6, 28, 12, 3, PLAYER_BELT);
  R(10, 28, 4, 3, PLAYER_BUCKLE);
  R(10, 29, 4, 1, '#ffe08a');
  // front arm (over torso)
  OR(17, 16 + P.frontDy, 4, 12, PLAYER_SHIRT);
  R(17, 16 + P.frontDy, 4, 2, PLAYER_SHIRT_HI);
  OR(17, 27 + P.frontDy, 4, 4, PLAYER_SKIN);
  // head with back-of-head shading
  OR(5, 2, 14, 13, PLAYER_SKIN);
  R(5, 10, 3, 5, PLAYER_SKIN_SH);
  // hair: top, back fall, fringe + sheen
  R(4, 1, 16, 4, PLAYER_HAIR);
  R(4, 4, 4, 8, PLAYER_HAIR);
  R(4, 1, 16, 1, PLAYER_HAIR_HI);
  R(7, 5, 9, 1, PLAYER_HAIR);
  R(11, 5, 2, 1, PLAYER_HAIR_HI);
  // face: brow, eye with pupil, mouth
  R(13, 6, 4, 1, PLAYER_OUTLINE);
  R(14, 7, 3, 3, '#ffffff');
  R(16, 7, 1, 3, PLAYER_OUTLINE);
  R(15, 12, 3, 1, '#b56552');
}

// ---------- boss sprites (48x48) ----------
function bossPainters(): Record<string, (ctx: CanvasRenderingContext2D) => void> {
  const m: Record<string, (ctx: CanvasRenderingContext2D) => void> = {};
  m.cave_guardian = (ctx) => {
    const R = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    const O = (x: number, y: number, w: number, h: number, c: string) => { R(x - 1, y - 1, w + 2, h + 2, '#120c18'); R(x, y, w, h, c); };
    const stone = '#5f6a78', stoneHi = '#7d8a9a', stoneSh = '#454f5c';
    // legs
    O(10, 38, 10, 9, stoneSh); O(28, 38, 10, 9, stoneSh);
    // arms
    O(2, 14, 9, 20, stoneSh); O(37, 14, 9, 20, stoneSh);
    O(1, 32, 11, 8, stone); O(36, 32, 11, 8, stone);   // fists
    // body
    O(10, 12, 28, 27, stone);
    R(12, 14, 10, 3, stoneHi); R(30, 34, 6, 4, stoneSh);
    // glowing core
    R(19, 22, 10, 10, '#3d1d5c'); R(21, 24, 6, 6, '#aa55ff'); R(23, 26, 2, 2, '#e6c4ff');
    // head
    O(14, 1, 20, 12, stone);
    R(16, 3, 16, 2, stoneHi);
    // eyes
    R(18, 5, 4, 3, '#00e5ff'); R(26, 5, 4, 3, '#00e5ff');
    R(19, 6, 2, 1, '#ffffff'); R(27, 6, 2, 1, '#ffffff');
    // crystal spikes
    const spike = (cx: number, cy: number, h: number) => {
      for (let i = 0; i < h; i++) {
        const w = Math.max(1, 3 - Math.floor(i / 2));
        R(cx - Math.ceil(w / 2), cy - i, w, 1, i % 2 === 0 ? '#00e5ff' : '#00b8d4');
      }
    };
    spike(8, 13, 7); spike(40, 13, 7); spike(24, 0, 6); spike(14, 30, 5); spike(34, 30, 5);
    // mouth
    R(20, 10, 8, 2, '#120c18');
  };
  m.forest_king = (ctx) => {
    const R = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    const O = (x: number, y: number, w: number, h: number, c: string) => { R(x - 1, y - 1, w + 2, h + 2, '#0d1a0d'); R(x, y, w, h, c); };
    const bark = '#6d4c2a', barkHi = '#8a6a3d', barkSh = '#4e3418';
    // root feet
    O(6, 40, 12, 7, barkSh); O(30, 40, 12, 7, barkSh);
    O(4, 44, 16, 3, bark); O(28, 44, 16, 3, bark);
    // trunk body
    O(13, 10, 22, 31, bark);
    R(15, 12, 6, 3, barkHi); R(29, 30, 4, 8, barkSh); R(16, 26, 3, 12, barkSh);
    // branch arms
    O(2, 14, 10, 6, bark); O(36, 14, 10, 6, bark);
    O(0, 18, 6, 5, barkSh); O(42, 18, 6, 5, barkSh);
    // leaf crown
    const leaf = '#2e7d32', leafHi = '#4caf50', leafSh = '#1b5e20';
    R(8, 0, 32, 12, leaf);
    R(4, 4, 40, 8, leaf);
    R(8, 0, 32, 3, leafHi);
    R(4, 9, 8, 4, leafSh); R(36, 9, 8, 4, leafSh);
    R(14, 2, 6, 2, leafSh); R(28, 4, 6, 2, leafSh);
    // face knot
    O(19, 16, 10, 12, barkSh);
    R(21, 18, 3, 3, '#d4ff5e'); R(26, 18, 3, 3, '#d4ff5e');   // glowing eyes
    R(22, 19, 1, 1, '#ffffff'); R(27, 19, 1, 1, '#ffffff');
    R(22, 24, 6, 2, '#0d1a0d');                                // mouth
  };
  m.nether_titan = (ctx) => {
    const R = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    const O = (x: number, y: number, w: number, h: number, c: string) => { R(x - 1, y - 1, w + 2, h + 2, '#1a0508'); R(x, y, w, h, c); };
    const rock = '#4e342e', rockHi = '#6d4c41', rockSh = '#3e2723';
    const fire = '#ff5722', fireHi = '#ffab40';
    // legs
    O(8, 36, 12, 11, rockSh); O(28, 36, 12, 11, rockSh);
    // arms
    O(0, 12, 10, 22, rockSh); O(38, 12, 10, 22, rockSh);
    O(0, 31, 11, 9, rock); O(37, 31, 11, 9, rock);             // fists
    // torso
    O(10, 10, 28, 28, rock);
    R(12, 12, 10, 3, rockHi); R(30, 32, 6, 4, rockSh);
    // magma cracks
    R(14, 24, 20, 2, fire); R(18, 18, 2, 8, fire); R(28, 20, 2, 6, fire);
    R(16, 23, 3, 2, fireHi); R(22, 23, 3, 2, fireHi);
    // head
    O(15, 0, 18, 11, rock);
    R(17, 2, 14, 2, rockHi);
    // horns
    O(10, 0, 4, 7, rockSh); O(34, 0, 4, 7, rockSh);
    // eyes
    R(18, 5, 4, 3, fireHi); R(26, 5, 4, 3, fireHi);
    R(19, 6, 2, 1, '#fff8e1'); R(27, 6, 2, 1, '#fff8e1');
    // mouth
    R(20, 10, 8, 2, '#1a0508');
  };
  return m;
}

// ---------- npc sprites (24x48, facing right) ----------
function npcPainters(): Record<string, (ctx: CanvasRenderingContext2D) => void> {
  const OUT = '#161009';
  const SKIN = '#f6c391', SKIN_SH = '#d9a066';
  const m: Record<string, (ctx: CanvasRenderingContext2D) => void> = {};
  const base = (bodyCol: string, bodySh: string) => (ctx: CanvasRenderingContext2D) => {
    const R = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    const OR = (x: number, y: number, w: number, h: number, c: string) => { R(x - 1, y - 1, w + 2, h + 2, OUT); R(x, y, w, h, c); };
    // legs + shoes
    OR(7, 31, 5, 11, '#37474f'); OR(12, 31, 5, 11, '#37474f');
    OR(6, 41, 7, 4, '#263238'); OR(12, 41, 7, 4, '#263238');
    // torso + arms (skin hands at sides)
    OR(6, 15, 12, 14, bodyCol);
    OR(2, 17, 4, 12, bodySh); OR(18, 17, 4, 12, bodySh);
    OR(2, 28, 4, 4, SKIN_SH); OR(18, 28, 4, 4, SKIN);
    // head
    OR(5, 2, 14, 13, SKIN);
    R(5, 10, 3, 5, SKIN_SH);
    // face
    R(13, 6, 4, 1, OUT);
    R(14, 7, 3, 3, '#ffffff'); R(16, 7, 1, 3, OUT);
    R(15, 12, 3, 1, '#b56552');
  };
  m.merchant = (ctx) => {
    base('#2e6fbe', '#21588f')(ctx);
    const R = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    // hat
    R(3, 0, 18, 3, '#5d4037'); R(7, -0 + 1, 10, 3, '#6d4c41'); R(3, 2, 18, 1, '#3e2723');
    // beard
    R(8, 13, 8, 4, '#b0bec5'); R(9, 17, 6, 2, '#90a4ae');
    // vest details
    R(10, 15, 4, 12, '#1565c0');
    R(10, 26, 4, 3, '#ffca28');  // coin pouch
  };
  m.blacksmith = (ctx) => {
    base('#5d4037', '#4e342e')(ctx);
    const R = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    // bandana
    R(4, 1, 16, 4, '#c62828'); R(4, 4, 16, 1, '#8e0000');
    // apron
    R(8, 15, 8, 12, '#6d4c41'); R(8, 20, 8, 1, '#5d4037');
    // soot cheeks + stubble
    R(6, 9, 2, 2, '#616161'); R(17, 11, 1, 2, '#616161');
    // hammer held out front
    R(20, 20, 3, 8, '#8d6e63'); R(18, 16, 6, 4, '#757575'); R(18, 16, 6, 1, '#9e9e9e');
  };
  m.alchemist = (ctx) => {
    base('#7e57c2', '#5e35b1')(ctx);
    const R = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    // hood
    R(4, 0, 16, 5, '#4527a0'); R(4, 4, 5, 7, '#4527a0'); R(19, 4, 2, 6, '#4527a0');
    R(5, 0, 14, 1, '#673ab7');
    // robe trim
    R(6, 27, 12, 2, '#b39ddb');
    // flask
    R(19, 20, 4, 4, '#c8e6c9'); R(20, 23, 2, 5, '#66bb6a'); R(20, 24, 2, 3, '#43a047');
  };
  return m;
}

// ---------- crop painters (16x16, stages 1..3; stage 0 = seedlings) ----------
function cropPainter(type: number, stage: number): Painter {
  return (ctx, rand) => {
    ctx.clearRect(0, 0, ART, ART);
    const R = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    const g1 = '#8bc34a', g2 = '#689f38', g3 = '#4c8c2b';
    if (stage === 0) {
      // tiny seedlings
      R(5, 13, 1, 2, g1); R(9, 13, 1, 2, g1); R(11, 14, 1, 1, g1);
      R(4, 12, 1, 1, g2); R(10, 12, 1, 1, g2);
      return;
    }
    if (type === B.WHEAT) {
      const h = stage === 1 ? 5 : stage === 2 ? 9 : 12;
      for (const sx of [3, 7, 11]) {
        R(sx, 15 - h, 1, h, stage === 3 ? '#c9a227' : g2);
        R(sx + 1, 14 - h + 2, 1, h - 2, g1);
        if (stage === 3) {
          R(sx - 1, 15 - h - 2, 3, 3, '#e6c229');   // grain head
          R(sx, 15 - h - 3, 1, 1, '#f2d449');
        } else {
          R(sx - 1, 15 - h, 1, 2, g3);
        }
      }
      if (stage === 3) { px(ctx, 7, 3, '#f2d449'); px(ctx, 12, 4, '#f2d449'); }
    } else if (type === B.CARROT) {
      const h = stage === 1 ? 5 : stage === 2 ? 9 : 12;
      for (const sx of [5, 8, 11]) {
        R(sx, 15 - h, 1, h, g1);
        R(sx - 1, 15 - h + 1, 1, Math.max(1, h - 3), g2);
        R(sx + 1, 15 - h + 2, 1, Math.max(1, h - 4), g3);
      }
      if (stage === 3) {
        R(6, 13, 3, 2, '#ff8c42');                    // root peeking
        R(7, 12, 1, 1, '#ffab66');
      }
    } else { // potato
      const r = 2 + stage * 2;
      for (let i = 0; i < 5; i++) {
        const cx = 3 + i * 2.6, cy = 15 - r + (i % 2) * 2;
        R(Math.round(cx), Math.round(cy), 2, r, i % 2 ? g1 : g2);
        px(ctx, Math.round(cx) + 1, Math.round(cy), g3);
        void rand;
      }
      if (stage === 3) { px(ctx, 6, 8, '#aed581'); px(ctx, 10, 6, '#aed581'); }
    }
  };
}

/** Soft radial white glow, tinted via vertex colors when drawn. */
function glowPainter(ctx: CanvasRenderingContext2D): void {
  const grad = ctx.createRadialGradient(8, 8, 1, 8, 8, 8);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, ART, ART);
}

// ---------- atlas assembly ----------
export interface Atlas {
  texture: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
  /** uv rect (u0,v0,u1,v1) for a block/item id (uses variant cells when 4 exist). */
  uvFor(id: number, variant: number): [number, number, number, number];
  /** mob uv rect + art aspect (w/h of drawn art) */
  mobUV(type: string): [number, number, number, number];
  /** player frames: [idle, walkA, walkB] */
  playerUVs: [number, number, number, number][];
  playerUV: [number, number, number, number];
  bossUV(type: string): [number, number, number, number];
  npcUV(type: string): [number, number, number, number];
  cropUV(type: number, stage: number): [number, number, number, number];
  /** soft radial white glow sprite, tint via vertex colors (mob halos) */
  glowUV: [number, number, number, number];
  iconURL(id: number): string;
}

export function buildAtlas(): Atlas {
  const blockPainters = painters();

  // item icon painter table (ids not covered by block tiles)
  const C = BLOCK_COLORS;
  const iconPainters: Record<number, Painter> = {
    [B.WOOD_PICKAXE]: toolIcon('pickaxe', '#a1887f'),
    [B.STONE_PICKAXE]: toolIcon('pickaxe', '#9e9e9e'),
    [B.IRON_PICKAXE]: toolIcon('pickaxe', '#cfd8dc'),
    [B.DIAMOND_PICKAXE]: toolIcon('pickaxe', '#00e5ff'),
    [B.WOOD_AXE]: toolIcon('axe', '#a1887f'),
    [B.STONE_AXE]: toolIcon('axe', '#9e9e9e'),
    [B.IRON_AXE]: toolIcon('axe', '#cfd8dc'),
    [B.DIAMOND_AXE]: toolIcon('axe', '#00e5ff'),
    [B.WOOD_SWORD]: toolIcon('sword', '#a1887f'),
    [B.STONE_SWORD]: toolIcon('sword', '#9e9e9e'),
    [B.IRON_SWORD]: toolIcon('sword', '#cfd8dc'),
    [B.PLATINUM_SWORD]: toolIcon('sword', '#e5e5e5'),
    [B.IRON_INGOT]: ingotIcon(C[B.IRON_INGOT]),
    [B.GOLD_INGOT]: ingotIcon(C[B.GOLD_INGOT]),
    [B.PLATINUM_INGOT]: ingotIcon(C[B.PLATINUM_INGOT]),
    [B.DIAMOND]: gemIcon('#00e5ff'),
    [B.POTION_HEALTH]: potionIcon('#f44336'),
    [B.POTION_SPEED]: potionIcon('#00e676'),
    [B.POTION_LIGHT]: potionIcon('#ffd740'),
    [B.BONE]: boneIcon(),
    [B.LEATHER]: (ctx, rand) => blobIcon(C[B.LEATHER])(ctx, rand),
    [B.SLIME]: (ctx, rand) => blobIcon(C[B.SLIME], true)(ctx, rand),
    [B.CHITIN]: (ctx, rand) => blobIcon(C[B.CHITIN])(ctx, rand),
    [B.MAGMA_SHELL]: (ctx, rand) => blobIcon(C[B.MAGMA_SHELL])(ctx, rand),
    [B.CHARCOAL]: (ctx, rand) => blobIcon('#212121')(ctx, rand),
    [B.LAPIS_LAZULI]: (ctx, rand) => blobIcon(C[B.LAPIS_LAZULI])(ctx, rand),
    [B.GUNPOWDER]: (ctx, rand) => blobIcon(C[B.GUNPOWDER])(ctx, rand),
    [B.LEATHER_HELMET]: armorIcon('head', '#8d6e63'),
    [B.LEATHER_CHEST]: armorIcon('body', '#8d6e63'),
    [B.LEATHER_LEGS]: armorIcon('legs', '#8d6e63'),
    [B.WOOD_HELMET]: armorIcon('head', '#a1887f'),
    [B.WOOD_CHEST]: armorIcon('body', '#a1887f'),
    [B.WOOD_LEGS]: armorIcon('legs', '#a1887f'),
    [B.IRON_HELMET]: armorIcon('head', '#cfd8dc'),
    [B.IRON_CHEST]: armorIcon('body', '#cfd8dc'),
    [B.IRON_LEGS]: armorIcon('legs', '#cfd8dc'),
    [B.PLATINUM_HELMET]: armorIcon('head', '#e5e5e5'),
    [B.PLATINUM_CHEST]: armorIcon('body', '#e5e5e5'),
    [B.PLATINUM_LEGS]: armorIcon('legs', '#e5e5e5'),
    [B.DIAMOND_HELMET]: armorIcon('head', '#00e5ff'),
    [B.DIAMOND_CHEST]: armorIcon('body', '#00e5ff'),
    [B.DIAMOND_LEGS]: armorIcon('legs', '#00e5ff'),
    [B.HOE]: toolIcon('hoe', '#8d6e63'),
    [B.FISHING_ROD]: toolIcon('rod', '#a1887f'),
    [B.WHEAT_SEEDS]: pouchIcon('#9ccc65'),
    [B.CARROT_SEEDS]: pouchIcon('#ff8c42'),
    [B.POTATO_SEEDS]: pouchIcon('#d9b380'),
    [B.WHEAT]: wheatIcon(),
    [B.CARROT]: carrotIcon(),
    [B.POTATO]: potatoIcon(),
    [B.FISH]: fishIcon('#7ec8ff'),
    [B.SALMON]: fishIcon('#ff9e9e'),
    [B.TUNA]: fishIcon('#5c7fa3'),
    [B.CLOWNFISH]: fishIcon('#ff6d3a', true),
  };

  // Count cells: blocks x4 variants + single-cell icons + mobs + player/boss/npc/crops
  const blockIds = Object.keys(blockPainters).map(Number);
  const iconIds = Object.keys(iconPainters).map(Number);
  const mobsP = mobPainters();
  const mobNames = Object.keys(mobsP);
  const bossesP = bossPainters();
  const bossNames = Object.keys(bossesP);
  const npcsP = npcPainters();
  const npcNames = Object.keys(npcsP);
  const cropIds = [B.WHEAT, B.CARROT, B.POTATO];
  const cropStages = 4;                    // 0..3
  const totalCells = blockIds.length * 4 + iconIds.length + mobNames.length + 2
    + cropIds.length * cropStages;
  // headroom rows for tall sprites: player 3×3 + bosses 2×3 + npcs 3×3 = 24 rows
  const rows = Math.ceil(totalCells / COLS) + 26;
  const canvas = document.createElement('canvas');
  canvas.width = COLS * CELL;
  canvas.height = rows * CELL + 4;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = ART; tileCanvas.height = ART;
  const tctx = tileCanvas.getContext('2d')!;

  let cellIndex = 0;
  const uvById = new Map<number, [number, number, number, number]>(); // first variant cell
  const cellById = new Map<number, number>();

  function paintCell(painter: Painter, seed: number): number {
    const c = cellIndex++;
    const col = c % COLS, row = Math.floor(c / COLS);
    tctx.clearRect(0, 0, ART, ART);
    painter(tctx, mulberry(seed));
    const ox = col * CELL + PAD, oy = row * CELL + PAD;
    ctx.drawImage(tileCanvas, ox, oy);
    // replicate edges into padding (mipmap bleed guard)
    ctx.drawImage(tileCanvas, 0, 0, ART, 1, ox - PAD, oy, PAD, PAD);           // top-left corner block
    ctx.drawImage(tileCanvas, 0, 0, ART, 1, ox, oy - PAD, ART, PAD);           // top
    ctx.drawImage(tileCanvas, 0, ART - 1, ART, 1, ox, oy + ART, ART, PAD);     // bottom
    ctx.drawImage(tileCanvas, 0, 0, 1, ART, ox - PAD, oy, PAD, ART);           // left
    ctx.drawImage(tileCanvas, ART - 1, 0, 1, ART, ox + ART, oy, PAD, ART);     // right
    ctx.drawImage(tileCanvas, 0, ART - 1, ART, 1, ox - PAD, oy + ART, PAD * 2, PAD * 2);
    ctx.drawImage(tileCanvas, ART - 1, ART - 1, ART, 1, ox + ART, oy + ART, PAD * 2, PAD * 2);
    ctx.drawImage(tileCanvas, ART - 1, 0, 1, ART, ox + ART, oy - PAD, PAD * 2, PAD * 2);
    ctx.drawImage(tileCanvas, 0, 0, 1, ART, ox - PAD, oy - PAD, PAD * 2, PAD * 2);
    return c;
  }

  for (const id of blockIds) {
    const base = cellIndex;
    for (let v = 0; v < 4; v++) paintCell(blockPainters[id], id * 131 + v * 7919);
    cellById.set(id, base);
  }
  for (const id of iconIds) {
    paintCell(iconPainters[id], id * 977);
    cellById.set(id, cellIndex - 1);
  }
  // soft radial white glow sprite, tinted via vertex colors (mob halos)
  const glowCell = paintCell(glowPainter, 0);

  function cellUV(c: number): [number, number, number, number] {
    const col = c % COLS, row = Math.floor(c / COLS);
    const u0 = (col * CELL + PAD + 0.02) / canvas.width;
    const v1 = 1 - (row * CELL + PAD + 0.02) / canvas.height;
    const u1 = (col * CELL + PAD + ART - 0.02) / canvas.width;
    const v0 = 1 - (row * CELL + PAD + ART - 0.02) / canvas.height;
    return [u0, v0, u1, v1];
  }

  // mob sprites use a wider cell strip: allocate 2 cells side by side (40px)
  const mobUVs = new Map<string, [number, number, number, number]>();
  for (const name of mobNames) {
    const c = cellIndex;
    // ensure two horizontally adjacent cells in the same row
    if (c % COLS === COLS - 1) cellIndex++; // skip last column
    cellIndex += 2;
    const col = c % COLS, row = Math.floor(c / COLS);
    tctx.clearRect(0, 0, ART, ART);
    mobsP[name](tctx);
    const ox = col * CELL + PAD, oy = row * CELL + PAD + (CELL * 2 - MOH) / 2;
    ctx.drawImage(tileCanvas, 0, 0, MOW, MOH, ox - 1, oy, MOW + 2, MOH);
    const u0 = (col * CELL + PAD) / canvas.width;
    const v1 = 1 - (oy - 2) / canvas.height;
    const u1 = (col * CELL + PAD + MOW) / canvas.width;
    const v0 = 1 - (oy + MOH) / canvas.height;
    mobUVs.set(name, [u0, v0, u1, v1]);
  }
  // player sprites: 3 frames (0 idle, 1/2 walk), each 24x48 in its own slot.
  // 48px art + 2px padding needs 3 rows (60px) of vertical spacing per frame
  // and never may start in the last column (24px wide > 16px cell art area).
  const playerUVs: [number, number, number, number][] = [];
  {
    const pcv = document.createElement('canvas');
    pcv.width = 24; pcv.height = 48;
    const pc = pcv.getContext('2d')!;
    for (let f = 0; f < 3; f++) {
      if (cellIndex % COLS > COLS - 2) cellIndex += COLS - (cellIndex % COLS); // wrap row
      const c = cellIndex;
      const col = c % COLS, row = Math.floor(c / COLS);
      cellIndex += COLS * 3;
      drawPlayerFrame(pc, f);
      const ox = col * CELL + PAD, oy = row * CELL + PAD;
      ctx.drawImage(pcv, ox, oy);
      playerUVs.push([
        ox / canvas.width,
        1 - (oy + 48) / canvas.height,
        (ox + 24) / canvas.width,
        1 - oy / canvas.height,
      ]);
    }
  }

  // crop stage sprites: single 16px cells via paintCell
  const cropUVs = new Map<string, [number, number, number, number]>();
  for (const id of cropIds) {
    for (let s = 0; s < cropStages; s++) {
      paintCell(cropPainter(id, s), id * 131 + s * 613);
      cropUVs.set(`${id}:${s}`, cellUV(cellIndex - 1));
    }
  }

  // tall sprites: bosses (48x48, 3 cells wide) and npcs (24x48)
  const bigUVs = new Map<string, [number, number, number, number]>();
  function allocTall(
    canvasArt: { width: number; height: number },
    draw: (c: CanvasRenderingContext2D) => void,
    colsNeeded: number
  ): [number, number, number, number] {
    if (cellIndex % COLS > COLS - colsNeeded) cellIndex += COLS - (cellIndex % COLS);
    const c = cellIndex;
    const col = c % COLS, row = Math.floor(c / COLS);
    cellIndex += COLS * 3;
    const ox = col * CELL + PAD, oy = row * CELL + PAD;
    ctx.drawImage(canvasArt as HTMLCanvasElement, ox, oy);
    return [
      ox / canvas.width,
      1 - (oy + canvasArt.height) / canvas.height,
      (ox + canvasArt.width) / canvas.width,
      1 - oy / canvas.height,
    ];
  }
  for (const name of bossNames) {
    const bcv = document.createElement('canvas');
    bcv.width = 48; bcv.height = 48;
    bossesP[name](bcv.getContext('2d')!);
    bigUVs.set(name, allocTall(bcv, () => undefined, 4));
  }
  for (const name of npcNames) {
    const ncv = document.createElement('canvas');
    ncv.width = 24; ncv.height = 48;
    npcsP[name](ncv.getContext('2d')!);
    bigUVs.set('npc:' + name, allocTall(ncv, () => undefined, 2));
  }
  const bossUVs = bigUVs;

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestMipmapLinearFilter;
  texture.generateMipmaps = true;
  // NoColorSpace: keep raw sRGB bytes — the renderer runs LinearSRGB output
  // so no conversion happens anywhere (Canvas-2D-equivalent color pipeline).

  const iconCache = new Map<number, string>();
  const atlas: Atlas = {
    texture,
    canvas,
    uvFor(id: number, variant: number): [number, number, number, number] {
      const base = cellById.get(id) ?? cellById.get(B.DIRT)!;
      return cellUV(base + (variant & 3));
    },
    mobUV(type: string): [number, number, number, number] {
      return mobUVs.get(type) ?? mobUVs.get('slime')!;
    },
    bossUV(type: string): [number, number, number, number] {
      return bossUVs.get(type) ?? bossUVs.get('cave_guardian')!;
    },
    npcUV(type: string): [number, number, number, number] {
      return bossUVs.get('npc:' + type) ?? bossUVs.get('npc:merchant')!;
    },
    cropUV(type: number, stage: number): [number, number, number, number] {
      return cropUVs.get(`${type}:${stage}`) ?? cropUVs.get(`${B.WHEAT}:0`)!;
    },
    glowUV: cellUV(glowCell),
    playerUVs,
    playerUV: playerUVs[0],
    iconURL(id: number): string {
      let url = iconCache.get(id);
      if (!url) {
        const [u0, v0, u1, v1] = atlas.uvFor(id, 0);
        const sx = u0 * canvas.width, sy = (1 - v1) * canvas.height;
        const sw = (u1 - u0) * canvas.width, sh = (v1 - v0) * canvas.height;
        const c2 = document.createElement('canvas');
        c2.width = 48; c2.height = 48;
        const cctx = c2.getContext('2d')!;
        cctx.imageSmoothingEnabled = false;
        cctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, 48, 48);
        url = c2.toDataURL();
        iconCache.set(id, url);
      }
      return url;
    },
  };
  return atlas;
}
