// World storage: two flat Uint16Arrays (fg tiles + bg walls) with chunk-level
// dirty tracking for the mesher and a per-column "top opaque" heightmap for
// sky light seeding.

import { B } from './types';
import { WORLD_W, WORLD_H, CHUNK, CHUNKS_X, CHUNKS_Y, isSolid } from './constants';

export class World {
  readonly w = WORLD_W;
  readonly h = WORLD_H;
  tiles: Uint16Array;    // fg layer (block ids go up to 805 — must be 16-bit)
  walls: Uint16Array;    // bg layer
  time = 400;
  seed = 0;

  /** dirty chunks keyed cy*CHUNKS_X+cx (need remesh) */
  dirty = new Set<number>();
  /** per-column y of the first light-blocking tile (solid or water); h if none */
  topOpaque: Int16Array;

  constructor() {
    this.tiles = new Uint16Array(this.w * this.h);
    this.walls = new Uint16Array(this.w * this.h);
    this.topOpaque = new Int16Array(this.w).fill(this.h);
  }

  idx(x: number, y: number): number { return y * this.w + x; }

  get(x: number, y: number): number {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return B.BEDROCK;
    return this.tiles[y * this.w + x];
  }

  getSafe(x: number, y: number): number {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return -1;
    return this.tiles[y * this.w + x];
  }

  getWall(x: number, y: number): number {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return B.AIR;
    return this.walls[y * this.w + x];
  }

  /** Raw set during world generation (no dirty tracking, no light updates). */
  setRaw(x: number, y: number, tile: number, wall?: number): void {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return;
    const i = y * this.w + x;
    this.tiles[i] = tile;
    if (wall !== undefined) this.walls[i] = wall;
  }

  blocksSky(b: number): boolean {
    return b !== B.AIR && b !== B.VINE && b !== B.TORCH && b !== B.MUSHROOM &&
      b !== B.GLOW_TULIP && b !== B.CANDLE && b !== B.SAPLING && b !== B.STALACTITE &&
      b !== B.STALAGMITE && b !== B.CORAL && b !== B.BAMBOO;
    // note: logs & leaves DO block sky (trees cast shade), water blocks partially
  }

  /** Recompute topOpaque for one column (used at gen time and incrementally). */
  recomputeColumn(x: number): void {
    let y = 0;
    for (; y < this.h; y++) {
      if (this.blocksSky(this.tiles[y * this.w + x])) break;
    }
    this.topOpaque[x] = y;
  }

  computeAllColumns(): void {
    for (let x = 0; x < this.w; x++) this.recomputeColumn(x);
  }

  markChunkDirty(x: number, y: number): void {
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK);
    if (cx < 0 || cy < 0 || cx >= CHUNKS_X || cy >= CHUNKS_Y) return;
    this.dirty.add(cy * CHUNKS_X + cx);
  }

  markRectDirty(x0: number, y0: number, x1: number, y1: number): void {
    const cx0 = Math.max(0, Math.floor(x0 / CHUNK)), cy0 = Math.max(0, Math.floor(y0 / CHUNK));
    const cx1 = Math.min(CHUNKS_X - 1, Math.floor(x1 / CHUNK)), cy1 = Math.min(CHUNKS_Y - 1, Math.floor(y1 / CHUNK));
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++)
        this.dirty.add(cy * CHUNKS_X + cx);
  }

  /**
   * Runtime block edit: updates storage, heightmap, marks affected chunk(s)
   * dirty (including neighbors when on a chunk border, for smooth lighting
   * corners). Returns nothing; lighting relight is driven separately.
   */
  set(x: number, y: number, tile: number): void {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return;
    const i = y * this.w + x;
    if (this.tiles[i] === tile) return;
    this.tiles[i] = tile;
    this.recomputeColumn(x);
    this.markChunkDirty(x, y);
    // neighbor chunks need remesh too when editing border tiles (corner light sampling)
    const lx = x % CHUNK, ly = y % CHUNK;
    if (lx === 0) this.markChunkDirty(x - 1, y);
    if (lx === CHUNK - 1) this.markChunkDirty(x + 1, y);
    if (ly === 0) this.markChunkDirty(x, y - 1);
    if (ly === CHUNK - 1) this.markChunkDirty(x, y + 1);
  }

  setWallRaw(x: number, y: number, wall: number): void {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return;
    this.walls[y * this.w + x] = wall;
  }

  /** Solid check used by physics. */
  solidAt(x: number, y: number): boolean {
    return isSolid(this.get(x, y));
  }

  /** First solid ground from the top for a column; h if none. */
  surfaceY(x: number): number {
    for (let y = 0; y < this.h; y++) {
      const b = this.tiles[y * this.w + x];
      if (b !== B.AIR && b !== B.WATER && isSolid(b)) return y;
    }
    return this.h;
  }
}
