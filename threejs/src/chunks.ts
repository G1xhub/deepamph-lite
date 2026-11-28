// Terrain rendering: one mesh per 64x64 chunk, quads merged into a single
// BufferGeometry with per-vertex light (sky/block channels) and atlas UVs.
// Day/night is a shader uniform, so chunk meshes are only rebuilt when the
// world actually changes — zooming out is free.

import * as THREE from 'three';
import { B } from './types';
import { World } from './world';
import { Lighting } from './lighting';
import { Atlas } from './atlas';
import { CHUNK, CHUNKS_X, CHUNKS_Y, coversWall } from './constants';

const VERT = /* glsl */`
attribute vec2 aLight;   // sky, block (0..1)
attribute vec3 aOpts;    // x: alpha, y: water flag, z: fog (unexplored)
varying vec2 vUv;
varying vec2 vLight;
varying vec3 vOpts;
varying vec2 vWorld;
void main() {
  vUv = uv;
  vLight = aLight;
  vOpts = aOpts;
  vWorld = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */`
uniform sampler2D map;
uniform float dayF;    // 0..1 global sky brightness
uniform float time;
varying vec2 vUv;
varying vec2 vLight;
varying vec3 vOpts;
varying vec2 vWorld;
void main() {
  if (vOpts.z > 0.5) {
    // fog of war: unexplored tile — pitch black, independent of sky/texture
    // (also bypasses the alpha discard so merged fog quads have no holes)
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  vec4 tex = texture2D(map, vUv);
  if (tex.a < 0.03) discard;

  float sky = vLight.x * dayF;
  float blk = vLight.y;
  float l = max(sky, blk);
  // warm tint where block light dominates (torches, lava)
  vec3 lightCol = vec3(l) + vec3(0.24, 0.10, -0.08) * blk * (1.0 - min(sky, 1.0));
  // explored areas keep a readable floor even at night (previously 0.06)
  lightCol = max(lightCol, vec3(0.15));
  lightCol = min(lightCol, vec3(1.25));

  float alpha = vOpts.x;
  if (vOpts.y > 0.5) {
    // water shimmer
    alpha *= 0.82 + 0.10 * sin(time * 2.0 + vWorld.x * 1.7 + vWorld.y * 0.9);
  }
  vec3 col = tex.rgb * lightCol;
  gl_FragColor = vec4(col, alpha);
}
`;

function makeTerrainMaterial(atlas: Atlas): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: atlas.texture },
      dayF: { value: 1 },
      time: { value: 0 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
  });
}

interface ChunkMesh {
  mesh: THREE.Mesh;
  lastUsed: number;
}

export class ChunkManager {
  private material: THREE.ShaderMaterial;
  private chunks = new Map<number, ChunkMesh>();
  private frame = 0;
  builtCount = 0;

  constructor(
    private scene: THREE.Scene,
    private world: World,
    private light: Lighting,
    private atlas: Atlas,
    private viewRadius = 4,        // chunks ring always resident around player
    private budgetMs = 6
  ) {
    this.material = makeTerrainMaterial(atlas);
  }

  setDayFactor(f: number): void { this.material.uniforms.dayF.value = f; }
  setTime(t: number): void { this.material.uniforms.time.value = t; }

  /** Synchronous initial build of the ring around spawn (loading screen). */
  buildInitial(px: number, py: number): void {
    const pcx = Math.floor(px / CHUNK), pcy = Math.floor(py / CHUNK);
    const r = this.viewRadius;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const cx = pcx + dx, cy = pcy + dy;
        if (cx < 0 || cy < 0 || cx >= CHUNKS_X || cy >= CHUNKS_Y) continue;
        this.buildChunk(cx, cy);
      }
    }
    this.world.dirty.clear();
  }

  update(px: number, py: number): void {
    this.frame++;
    const t0 = performance.now();
    const pcx = Math.floor(px / CHUNK), pcy = Math.floor(py / CHUNK);

    // 1. dirty chunks first (world edits)
    if (this.world.dirty.size > 0) {
      for (const key of this.world.dirty) {
        const cx = key % CHUNKS_X, cy = Math.floor(key / CHUNKS_X);
        if (this.chunks.has(key)) this.buildChunk(cx, cy);
        if (performance.now() - t0 > this.budgetMs) break;
      }
      this.world.dirty.clear();
    }

    // 2. missing chunks in view ring, nearest first
    const r = this.viewRadius;
    const wanted: { cx: number; cy: number; d: number }[] = [];
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const cx = pcx + dx, cy = pcy + dy;
        if (cx < 0 || cy < 0 || cx >= CHUNKS_X || cy >= CHUNKS_Y) continue;
        const key = cy * CHUNKS_X + cx;
        if (!this.chunks.has(key)) wanted.push({ cx, cy, d: dx * dx + dy * dy });
      }
    }
    wanted.sort((a, b) => a.d - b.d);
    for (const w of wanted) {
      this.buildChunk(w.cx, w.cy);
      if (performance.now() - t0 > this.budgetMs) break;
    }

    // 3. LRU dispose outside ring + touch used
    const maxD = (r + 1) * (r + 1);
    for (const [key, cm] of this.chunks) {
      const cx = key % CHUNKS_X, cy = Math.floor(key / CHUNKS_X);
      const d = (cx - pcx) * (cx - pcx) + (cy - pcy) * (cy - pcy);
      if (d > maxD) {
        this.scene.remove(cm.mesh);
        cm.mesh.geometry.dispose();
        this.chunks.delete(key);
      }
    }
  }

  private buildChunk(cx: number, cy: number): void {
    const key = cy * CHUNKS_X + cx;
    const x0 = cx * CHUNK, y0 = cy * CHUNK;

    const pos: number[] = [];
    const uvs: number[] = [];
    const lightAttr: number[] = [];
    const opts: number[] = [];
    const idx: number[] = [];
    let vcount = 0;

    const W = this.world.w;
    const sky = this.light.sky, blk = this.light.block;

    // corner light = average of the 4 tiles meeting at that corner
    const corner = (x: number, y: number, out: [number, number]): void => {
      let s = 0, b = 0;
      const i00 = y * W + x, i10 = y * W + x + 1, i01 = (y + 1) * W + x, i11 = (y + 1) * W + x + 1;
      s = sky[i00] + sky[i10] + sky[i01] + sky[i11];
      b = blk[i00] + blk[i10] + blk[i01] + blk[i11];
      out[0] = s / 1020;
      out[1] = b / 1020;
    };

    const pushQuad = (
      x: number, y: number, w: number, z: number,
      uv: [number, number, number, number],   // [u0, v0bottom, u1, v1top]
      c00: [number, number], c10: [number, number], c11: [number, number], c01: [number, number],
      alpha: number, water: number, fog = 0
    ): void => {
      // world y grows down; three.js y is the negation → three-y -y is the
      // tile's UPPER edge, -(y+1) the LOWER edge
      const yTop = -y, yBot = -(y + 1);
      pos.push(x, yTop, z, x + w, yTop, z, x + w, yBot, z, x, yBot, z);
      // TL (u0, vTop), TR (u1, vTop), BR (u1, vBottom), BL (u0, vBottom)
      uvs.push(uv[0], uv[3], uv[2], uv[3], uv[2], uv[1], uv[0], uv[1]);
      lightAttr.push(c00[0], c00[1], c10[0], c10[1], c11[0], c11[1], c01[0], c01[1]);
      opts.push(alpha, water, fog, alpha, water, fog, alpha, water, fog, alpha, water, fog);
      // CCW winding for FrontSide: TL→BL→BR, TL→BR→TR
      idx.push(vcount, vcount + 3, vcount + 2, vcount, vcount + 2, vcount + 1);
      vcount += 4;
    };

    const tmpA: [number, number] = [0, 0];
    const tmpB: [number, number] = [0, 0];
    const tmpC: [number, number] = [0, 0];
    const tmpD: [number, number] = [0, 0];
    const zero: [number, number] = [0, 0];
    const fogUv: [number, number, number, number] = [0, 0, 1, 1]; // unused (FRAG returns before sampling)

    for (let y = y0; y < y0 + CHUNK; y++) {
      const row = y * W;
      let fogRun = -1;   // x start of the current unexplored run, -1 = none
      for (let x = x0; x <= x0 + CHUNK; x++) {
        const inChunk = x < x0 + CHUNK;
        const unexplored = inChunk && this.world.explored[row + x] === 0;
        if (unexplored) {
          if (fogRun < 0) fogRun = x;
          continue;
        }
        if (fogRun >= 0) {
          // merged black quad over the whole unexplored run (one per run,
          // not per tile — keeps unexplored chunks cheap to mesh)
          pushQuad(fogRun, y, x - fogRun, 0, fogUv, zero, zero, zero, zero, 1, 0, 1);
          fogRun = -1;
        }
        if (!inChunk) continue;

        const i = row + x;
        const fg = this.world.tiles[i];
        const wall = this.world.walls[i];

        if (fg !== B.AIR) {
          const variant = (x * 7 + y * 13) & 3;
          const uv = this.atlas.uvFor(fg, variant);
          corner(x, y, tmpA); corner(x + 1, y, tmpB); corner(x + 1, y + 1, tmpC); corner(x, y + 1, tmpD);
          const alpha = fg === B.GLASS ? 0.62 : fg === B.ICE ? 0.85 : fg === B.WATER ? 0.85 : 1;
          const water = fg === B.WATER ? 1 : 0;
          const z = fg === B.WATER ? 1.15 : 1;
          pushQuad(x, y, 1, z, uv, tmpA, tmpB, tmpC, tmpD, alpha, water);
        }

        if (wall !== B.AIR && !coversWall(fg)) {
          const uv = this.atlas.uvFor(wall, (x * 5 + y * 11) & 3);
          corner(x, y, tmpA); corner(x + 1, y, tmpB); corner(x + 1, y + 1, tmpC); corner(x, y + 1, tmpD);
          pushQuad(x, y, 1, 0, uv, tmpA, tmpB, tmpC, tmpD, 0.75, 0);
        }
      }
    }

    let cm = this.chunks.get(key);
    if (!cm) {
      const geo = new THREE.BufferGeometry();
      const mesh = new THREE.Mesh(geo, this.material);
      mesh.position.set(0, 0, 0);
      mesh.frustumCulled = true;
      this.scene.add(mesh);
      cm = { mesh, lastUsed: this.frame };
      this.chunks.set(key, cm);
      this.builtCount++;
    } else {
      cm.lastUsed = this.frame;
    }

    const geo = cm.mesh.geometry;
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('aLight', new THREE.Float32BufferAttribute(lightAttr, 2));
    geo.setAttribute('aOpts', new THREE.Float32BufferAttribute(opts, 3));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
  }

  dispose(): void {
    for (const [, cm] of this.chunks) {
      this.scene.remove(cm.mesh);
      cm.mesh.geometry.dispose();
    }
    this.chunks.clear();
    this.material.dispose();
  }
}
