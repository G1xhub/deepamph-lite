// Minimap: a 400x400 offscreen canvas (0.25 px per tile) updated
// incrementally per block edit — no periodic full-world re-encode like the
// original's 5 s rebuild, which caused hitches.

import { B } from './types';
import { World } from './world';
import { BLOCK_COLORS } from './constants';

const SCALE = 0.25;
const RGB = (() => {
  const t = new Map<number, [number, number, number]>();
  for (const [k, hex] of Object.entries(BLOCK_COLORS)) {
    const n = parseInt(hex.slice(1), 16);
    t.set(Number(k), [(n >> 16) & 255, (n >> 8) & 255, n & 255]);
  }
  return t;
})();

export class Minimap {
  canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private img: ImageData;

  constructor(private world: World) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.floor(world.w * SCALE);
    this.canvas.height = Math.floor(world.h * SCALE);
    this.ctx = this.canvas.getContext('2d')!;
    this.img = this.ctx.createImageData(this.canvas.width, this.canvas.height);
    this.rebuild();
  }

  rebuild(): void {
    const w = this.world, W = this.canvas.width, H = this.canvas.height;
    const data = this.img.data;
    for (let y = 0; y < H; y++) {
      const ty0 = Math.floor(y / SCALE), ty1 = Math.max(ty0, Math.floor((y + 1) / SCALE) - 1);
      for (let x = 0; x < W; x++) {
        const tx0 = Math.floor(x / SCALE), tx1 = Math.max(tx0, Math.floor((x + 1) / SCALE) - 1);
        let c: [number, number, number] | undefined;
        if (w.isExplored(tx0, ty0)) {
          const fg = w.get(tx0, ty0);
          const wall = w.getWall(tx0, ty0);
          if (fg !== B.AIR && fg !== B.WATER) c = RGB.get(fg);
          else if (fg === B.WATER) c = RGB.get(B.WATER);
          else if (wall !== B.AIR) {
            const wc = RGB.get(wall);
            if (wc) c = [wc[0] * 0.45, wc[1] * 0.45, wc[2] * 0.45];
          }
        }
        const i = (y * W + x) * 4;
        data[i] = c ? c[0] : 8;
        data[i + 1] = c ? c[1] : 8;
        data[i + 2] = c ? c[2] : 12;
        data[i + 3] = 255;
        void ty1; void tx1;
      }
    }
    this.ctx.putImageData(this.img, 0, 0);
  }

  /** Update one tile's pixel after an edit or reveal. */
  updateTile(tx: number, ty: number): void {
    const x = Math.floor(tx * SCALE), y = Math.floor(ty * SCALE);
    if (x < 0 || y < 0 || x >= this.canvas.width || y >= this.canvas.height) return;
    let c: [number, number, number] | undefined;
    if (this.world.isExplored(tx, ty)) {
      const fg = this.world.get(tx, ty);
      const wall = this.world.getWall(tx, ty);
      if (fg !== B.AIR && fg !== B.WATER) c = RGB.get(fg);
      else if (fg === B.WATER) c = RGB.get(B.WATER);
      else if (wall !== B.AIR) {
        const wc = RGB.get(wall);
        if (wc) c = [wc[0] * 0.45, wc[1] * 0.45, wc[2] * 0.45];
      }
    }
    const i = (y * this.canvas.width + x) * 4;
    this.img.data[i] = c ? c[0] : 8;
    this.img.data[i + 1] = c ? c[1] : 8;
    this.img.data[i + 2] = c ? c[2] : 12;
    this.img.data[i + 3] = 255;
    this.ctx.putImageData(this.img, x, y, x, y, 1, 1);
  }

  /** Draw a player-centered window into a target 2D context. */
  drawWindow(
    target: CanvasRenderingContext2D, px: number, py: number,
    tw: number, th: number, zoomTiles: number
  ): void {
    const half = zoomTiles / 2;
    const sx = Math.max(0, Math.min(this.canvas.width - 1, (px - half) * SCALE));
    const sy = Math.max(0, Math.min(this.canvas.height - 1, (py - half) * SCALE));
    const sw = Math.min(this.canvas.width - sx, zoomTiles * SCALE);
    const sh = Math.min(this.canvas.height - sy, zoomTiles * SCALE);
    target.imageSmoothingEnabled = false;
    target.clearRect(0, 0, tw, th);
    target.drawImage(this.canvas, sx, sy, sw, sh, 0, 0, tw, th);
    // player marker
    const mx = ((px * SCALE - sx) / sw) * tw;
    const my = ((py * SCALE - sy) / sh) * th;
    target.fillStyle = '#fff';
    target.fillRect(mx - 2, my - 2, 5, 5);
    target.strokeStyle = '#000';
    target.strokeRect(mx - 2.5, my - 2.5, 6, 6);
  }
}
