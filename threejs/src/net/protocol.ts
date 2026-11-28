// Wire protocol shared by the multiplayer client and the standalone server.
// Plain JSON over WebSocket. Field names are short but readable; snapshots
// replace whole collections (mobs, crops, furnaces) at ~10 Hz which keeps
// the message handling dumb and robust at the cost of a few kB/s.

import type { MobType, BossType, Npc, Crop, FurnaceState, ItemStack } from '../types';

/** Minimal per-player state a remote client needs to draw another player. */
export interface PlayerNetState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: boolean;
  grounded: boolean;
  hp: number;
  maxHp: number;
  level: number;
  heldId: number;          // held item id (0 = empty hand)
  dead?: boolean;          // death state synced so others see the fall
}

export interface RemotePlayerInfo {
  id: number;
  name: string;
  s: PlayerNetState;
}

export interface MobSnap {
  id: number;
  type: MobType;
  x: number;
  y: number;
  hp: number;
  facing: boolean;
  hurtTimer: number;
}

export interface BossSnap {
  id: number;
  type: BossType;
  x: number;
  y: number;
  vx: number;
  life: number;
  maxLife: number;
  phase: number;
  hurtTimer: number;
}

/** Skeleton bone projectile in flight (positions only; damage stays server-side). */
export interface ProjSnap {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface WorldEditMsg {
  x: number;
  y: number;
  t: number;
}

// ---------------------------------------------------------------- client → server
export type ClientMsg =
  | { t: 'hello'; name: string }
  | { t: 'state'; s: PlayerNetState }                       // ~20 Hz
  | { t: 'break'; x: number; y: number }
  | { t: 'place'; x: number; y: number; blockId: number }   // blockId = placeable block
  | { t: 'attack'; mobId: number; dmg: number }
  | { t: 'attackBoss'; bossId: number; dmg: number }
  | { t: 'toggleDoor'; x: number; y: number }
  | { t: 'till'; x: number; y: number }
  | { t: 'plant'; x: number; y: number; seedId: number }
  | { t: 'harvest'; x: number; y: number }
  | { t: 'furnaceOpen'; key: string }
  | { t: 'furnaceSlot'; key: string; slot: 'input' | 'fuel' | 'output'; item: ItemStack | null };

// ---------------------------------------------------------------- server → client
export interface WelcomeMsg {
  t: 'welcome';
  playerId: number;
  spawn: { x: number; y: number };
  seed: number;
  time: number;
  tiles: number[];                          // RLE
  walls: number[];                         // RLE
  npcs: Npc[];
  crops: Crop[];
  furnaces: Record<string, FurnaceState>;
  players: RemotePlayerInfo[];             // everyone already connected
}

export type ServerMsg =
  | WelcomeMsg
  | { t: 'joined'; player: RemotePlayerInfo }
  | { t: 'left'; playerId: number }
  | { t: 'reject'; reason: string }
  | { t: 'pState'; playerId: number; s: PlayerNetState }
  | {
      t: 'snapshot';
      time: number;
      mobs: MobSnap[];
      bosses: BossSnap[];
      projs: ProjSnap[];
      crops: Crop[];
      furnaces: Record<string, FurnaceState>;
    }
  | { t: 'tilesDiff'; tiles: WorldEditMsg[] }
  | { t: 'mobDied'; mobId: number; killerId: number; type: MobType; x: number; y: number }
  | { t: 'bossDied'; bossId: number; killerId: number; type: BossType; x: number; y: number }
  | { t: 'bossSpawn'; type: BossType; x: number; y: number }
  | { t: 'playerHurt'; dmg: number; kx: number; ky: number }        // to the hit client only
  | { t: 'harvestResult'; x: number; y: number; ok: boolean; cropType: number; itemN: number; seedsN: number };

/** Default server endpoints used by the menu UI. */
export const DEFAULT_SERVER_URL = 'ws://localhost:8080';
export const MAX_PLAYERS = 4;
