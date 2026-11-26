// Save/load with run-length encoding for the two tile layers (the original
// JSON.stringify'd 2.56M-cell nested arrays; RLE typically compresses a
// terrain world by >99%). v2 adds npcs, crops, quest/achievement progress.

import { PlayerState, FurnaceState, Npc, Crop, GameStats } from './types';
import { World } from './world';
import { SAVE_KEY } from './constants';

function rleEncode(arr: Uint16Array): number[] {
  const out: number[] = [];
  let run = 1;
  for (let i = 1; i <= arr.length; i++) {
    if (i < arr.length && arr[i] === arr[i - 1] && run < 65535) run++;
    else { out.push(run, arr[i - 1]); run = 1; }
  }
  return out;
}

function rleDecode(data: number[], target: Uint16Array): void {
  let p = 0;
  for (let i = 0; i < data.length; i += 2) {
    const run = data[i], v = data[i + 1];
    target.fill(v, p, p + run);
    p += run;
  }
}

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
  return w;
}

export function deleteSave(): void {
  localStorage.removeItem(SAVE_KEY);
}
