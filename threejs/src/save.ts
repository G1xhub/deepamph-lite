// Save/load for the browser (localStorage). The RLE codec itself lives in
// sim/rle.ts so the multiplayer server can reuse it without DOM imports.
// v2 adds npcs, crops, quest/achievement progress.

import { PlayerState, FurnaceState, Npc, Crop, GameStats } from './types';
import { World } from './world';
import { SAVE_KEY } from './constants';
import { rleEncode, rleDecode } from './sim/rle';

export interface QuestSave {
  progress: Record<string, number>;
  done: string[];
}

export interface SaveData {
  v: 1 | 2;
  seed: number;
  time: number;
  tiles: number[];
  walls: number[];
  player: PlayerState;
  furnaces: Record<string, FurnaceState>;
  // v2
  npcs?: Npc[];
  crops?: Crop[];
  quests?: QuestSave;
  achievements?: string[];
  stats?: GameStats;
  /** fog of war mask (RLE); old saves lack it → surface band fallback */
  explored?: number[];
}

export interface SaveExtras {
  npcs: Npc[];
  crops: Crop[];
  quests: QuestSave;
  achievements: string[];
  stats: GameStats;
}

export function saveGame(
  world: World, player: PlayerState, furnaces: Map<string, FurnaceState>, extras: SaveExtras
): boolean {
  try {
    const data: SaveData = {
      v: 2,
      seed: world.seed,
      time: world.time,
      tiles: rleEncode(world.tiles),
      walls: rleEncode(world.walls),
      explored: rleEncode(world.explored),
      player,
      furnaces: Object.fromEntries(furnaces),
      npcs: extras.npcs,
      crops: extras.crops,
      quests: extras.quests,
      achievements: extras.achievements,
      stats: extras.stats,
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch (e) {
    console.warn('save failed', e);
    return false;
  }
}

export function hasSave(): boolean {
  return localStorage.getItem(SAVE_KEY) !== null;
}

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as SaveData;
    if (data.v !== 1 && data.v !== 2) return null;
    return data;
  } catch {
    return null;
  }
}

export function worldFromSave(data: SaveData): World {
  const w = new World();
  w.seed = data.seed;
  w.time = data.time;
  rleDecode(data.tiles, w.tiles);
  rleDecode(data.walls, w.walls);
  w.computeAllColumns();
  if (data.explored) rleDecode(data.explored, w.explored);
  // old saves without the mask start fully fogged; the sky-light reveal in
  // game.ts (after the initial lighting pass) restores the surface crust
  return w;
}

export function deleteSave(): void {
  localStorage.removeItem(SAVE_KEY);
}
