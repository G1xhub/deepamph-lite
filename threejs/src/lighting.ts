// Lighting engine.
//
// Instead of the original's per-frame viewport BFS + per-tile darkness
// overlay, light is computed once per world edit into two global channels
// (sky / block) and baked into chunk mesh vertex attributes. The day/night
// factor is applied in the shader at render time, so terrain meshes stay
// static while the sun moves — zoom-out cost is near zero.
//
// sky light:  seeded from every tile with open sky above it (heightmap)
// block light: seeded from emissive blocks (torches, lava, crystals…)
// propagation: BFS with per-tile decay (air 0.05, water 0.08, solid 0.2)

import { B } from './types';
import { World } from './world';
import {
  EMISSIONS, LIGHT_DECAY_AIR, LIGHT_DECAY_WATER, LIGHT_DECAY_SOLID,
  LIGHT_WINDOW, isSolid,
} from './constants';

const DEC_AIR = Math.round(LIGHT_DECAY_AIR * 255);   // 13
const DEC_WATER = Math.round(LIGHT_DECAY_WATER * 255); // 20
const DEC_SOLID = Math.round(LIGHT_DECAY_SOLID * 255); // 51
const MAX_EMIT = Math.max(...Object.values(EMISSIONS));

function decayFor(tile: number): number {
  if (tile === B.WATER) return DEC_WATER;
  if (isSolid(tile)) return DEC_SOLID;
  return DEC_AIR;
}

/** Growable packed FIFO queue: entries are (cellIndex << 8) | level. */
class LightQueue {
  private buf = new Int32Array(1 << 18);
  private head = 0;
  private tail = 0;
  push(v: number): void {
    if (this.tail === this.buf.length) {
      if (this.head > this.buf.length >> 1) {
        this.buf.copyWithin(0, this.head, this.tail);
        this.tail -= this.head; this.head = 0;
      } else {
        const bigger = new Int32Array(this.buf.length * 2);
        bigger.set(this.buf);
        this.buf = bigger;
      }
    }
    this.buf[this.tail++] = v;
  }
  pop(): number { return this.buf[this.head++]; }
  get size(): number { return this.tail - this.head; }
  clear(): void { this.head = this.tail = 0; }
}

export class Lighting {
  sky: Uint8Array;
  block: Uint8Array;
  private q = new LightQueue();

  constructor(private world: World) {
    this.sky = new Uint8Array(world.w * world.h);
    this.block = new Uint8Array(world.w * world.h);
  }

  /** Full initial computation (loading screen). Channel: 'sky' | 'block' | 'both'. */
  computeInitial(): void {
    const w = this.world, W = w.w, H = w.h;
    const tiles = w.tiles;

    // ---- sky channel ----
    this.sky.fill(0);
    this.q.clear();
    for (let x = 0; x < W; x++) {
      const top = w.topOpaque[x];
      for (let y = 0; y < top; y++) {
        const i = y * W + x;
        this.sky[i] = 255;
        this.q.push((i << 8) | 255);
      }
    }
    this.propagate(this.sky);

    // ---- block channel ----
    this.block.fill(0);
    this.q.clear();
    for (let i = 0; i < tiles.length; i++) {
      const e = EMISSIONS[tiles[i]];
      if (e) {
        this.block[i] = Math.max(this.block[i], Math.round((e / 15) * 255));
        this.q.push((i << 8) | this.block[i]);
      }
    }
    this.propagate(this.block);
  }

  /** BFS over the whole world from current queue seeds. */
  private propagate(field: Uint8Array, bounds?: { x0: number; y0: number; x1: number; y1: number }): void {
    const w = this.world, W = w.w, H = w.h;
    const tiles = w.tiles;
    const x0 = bounds ? Math.max(0, bounds.x0) : 0;
    const y0 = bounds ? Math.max(0, bounds.y0) : 0;
    const x1 = bounds ? Math.min(W - 1, bounds.x1) : W - 1;
    const y1 = bounds ? Math.min(H - 1, bounds.y1) : H - 1;
    const q = this.q;

    while (q.size > 0) {
      const entry = q.pop();
      const i = entry >>> 8;
      const v = entry & 0xff;
      if (v === 0 || field[i] > v) continue;
      const x = i % W;
      const y = (i / W) | 0;
      // 4-neighbour spread
      // left
      if (x > x0) this.spread(field, tiles, i - 1, v);
      if (x < x1) this.spread(field, tiles, i + 1, v);
      if (y > y0) this.spread(field, tiles, i - W, v);
      if (y < y1) this.spread(field, tiles, i + W, v);
    }
  }

  private spread(field: Uint8Array, tiles: Uint16Array, ni: number, v: number): void {
    const nv = v - decayFor(tiles[ni]);
    if (nv > field[ni]) {
      field[ni] = nv;
      if (nv > 0) this.q.push((ni << 8) | nv);
    }
  }

  /**
   * Incremental relight around an edited tile. Recomputes both channels in a
   * window, seeds from open sky + emitters inside and from the light values
   * on the window border, then marks changed chunks dirty.
   */
  relight(cx: number, cy: number): void {
    const w = this.world, W = w.w, H = w.h;
    const R = LIGHT_WINDOW;
    const x0 = Math.max(0, cx - R), x1 = Math.min(W - 1, cx + R);
    const y0 = Math.max(0, cy - R), y1 = Math.min(H - 1, cy + R);
    const ww = x1 - x0 + 1, wh = y1 - y0 + 1;

    // refresh heightmap for affected columns
    for (let x = x0; x <= x1; x++) w.recomputeColumn(x);

    // snapshot old values to compute the changed bbox afterwards
    const oldSky = new Uint8Array(ww * wh);
    const oldBlk = new Uint8Array(ww * wh);
    for (let y = y0; y <= y1; y++) {
      const src = y * W + x0, dst = (y - y0) * ww;
      oldSky.set(this.sky.subarray(src, src + ww), dst);
      oldBlk.set(this.block.subarray(src, src + ww), dst);
    }

    // clear window
    for (let y = y0; y <= y1; y++) {
      const row = y * W;
      this.sky.fill(0, row + x0, row + x1 + 1);
      this.block.fill(0, row + x0, row + x1 + 1);
    }

    // seed + BFS sky
    this.q.clear();
    for (let x = x0; x <= x1; x++) {
      const top = Math.min(w.topOpaque[x], y1 + 1);
      for (let y = y0; y < top; y++) {
        const i = y * W + x;
        this.sky[i] = 255;
        this.q.push((i << 8) | 255);
      }
    }
    this.seedBorder(this.sky, x0, y0, x1, y1);
    this.propagate(this.sky, { x0, y0, x1, y1 });

    // seed + BFS block
    this.q.clear();
    for (let y = y0; y <= y1; y++) {
      const row = y * W;
      for (let x = x0; x <= x1; x++) {
        const e = EMISSIONS[w.tiles[row + x]];
        if (e) {
          const v = Math.round((e / 15) * 255);
          this.block[row + x] = v;
          this.q.push(((row + x) << 8) | v);
        }
      }
    }
    this.seedBorder(this.block, x0, y0, x1, y1);
    this.propagate(this.block, { x0, y0, x1, y1 });

    // changed bbox → dirty chunks (+1 ring for smooth corner sampling)
    let mnx = cx, mxx = cx, mny = cy, mxy = cy;
    for (let y = y0; y <= y1; y++) {
      const dst = (y - y0) * ww, src = y * W + x0;
      for (let x = 0; x < ww; x++) {
        if (this.sky[src + x] !== oldSky[dst + x] || this.block[src + x] !== oldBlk[dst + x]) {
          const wx = x0 + x;
          if (wx < mnx) mnx = wx; if (wx > mxx) mxx = wx;
          if (y < mny) mny = y; if (y > mxy) mxy = y;
        }
      }
    }
    w.markRectDirty(mnx - 1, mny - 1, mxx + 1, mxy + 1);
  }

  /** Push border-cell values as virtual sources so light flows back into the window. */
  private seedBorder(field: Uint8Array, x0: number, y0: number, x1: number, y1: number): void {
    const W = this.world.w;
    if (x0 > 0) {
      const col = x0 - 1;
      for (let y = y0; y <= y1; y++) {
        const v = field[y * W + col];
        if (v > 0) this.q.push(((y * W + col) << 8) | v);
      }
    }
    if (x1 < W - 1) {
      const col = x1 + 1;
      for (let y = y0; y <= y1; y++) {
        const v = field[y * W + col];
        if (v > 0) this.q.push(((y * W + col) << 8) | v);
      }
    }
    if (y0 > 0) {
      const row = (y0 - 1) * W;
      for (let x = x0; x <= x1; x++) {
        const v = field[row + x];
        if (v > 0) this.q.push(((row + x) << 8) | v);
      }
    }
    if (y1 < this.world.h - 1) {
      const row = (y1 + 1) * W;
      for (let x = x0; x <= x1; x++) {
        const v = field[row + x];
        if (v > 0) this.q.push(((row + x) << 8) | v);
      }
    }
  }

  /** Direct sample for entity/gameplay tinting. */
  lightAt(x: number, y: number): number {
    const w = this.world;
    if (x < 0 || x >= w.w || y < 0 || y >= w.h) return 1;
    const i = y * w.w + x;
    return Math.max(this.sky[i], this.block[i]) / 255;
  }

  skyAt(x: number, y: number): number {
    const w = this.world;
    if (x < 0 || x >= w.w || y < 0 || y >= w.h) return 1;
    return this.sky[y * w.w + x] / 255;
  }

  blockAt(x: number, y: number): number {
    const w = this.world;
    if (x < 0 || x >= w.w || y < 0 || y >= w.h) return 0;
    return this.block[y * w.w + x] / 255;
  }
}

/** 0.05 (night) … 1.0 (day) following the original's sunrise/sunset curves. */
export function dayFactor(time: number): number {
  const smooth = (t: number) => t * t * (3 - 2 * t);
  if (time >= 420 && time < 980) return 1;
  if (time >= 300 && time < 420) return 0.05 + 0.95 * smooth((time - 300) / 120);
  if (time >= 980 && time < 1100) return 1 - 0.95 * smooth((time - 980) / 120);
  return 0.05;
}
