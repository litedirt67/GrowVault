import type { BlockFolder } from '../assets/blocks/index';

export type Role = 'owner' | 'admin' | 'moderator' | 'vip' | 'player';

export type SupporterTier = 'none' | 'supporter' | 'super_supporter';

export type GamePhase = 'title' | 'playing' | 'paused';

export type WorldTheme = 'daylight' | 'sunset' | 'night' | 'harvest' | 'crystal';

export type ToolMode = 'fist' | 'wrench' | 'rod' | 'block' | 'magplant_remote';

export interface InventorySlot {
  blockId: number;
  count: number;
}

export interface StorageSlot {
  blockId: number;
  folder: BlockFolder;
  count: number;
}

export interface WorldData {
  name: string;
  width: number;
  height: number;
  fg: Uint16Array;
  bg: Uint16Array;
  spawnX: number; // tile col
  spawnY: number; // tile row
  ownerId: string;
  ownerName: string;
  isLocked: boolean;
  isPublic: boolean;
  theme: WorldTheme;
  dirty?: boolean;
}

export interface RleWorldPayload {
  name: string;
  ownerId: string;
  ownerName: string;
  isLocked: boolean;
  isPublic: boolean;
  width: number;
  height: number;
  theme: WorldTheme;
  fgIds: number[];
  fgLens: number[];
  bgIds: number[];
  bgLens: number[];
}

export interface ChatMessage {
  id: string;
  sender: string;
  role?: Role;
  supporterTier?: SupporterTier;
  text: string;
  kind: 'chat' | 'global' | 'system' | 'success' | 'warning' | 'error' | 'command';
  badge?: string;
  timestamp: number;
}

export interface PlayerActor {
  x: number; // world px
  y: number; // world px
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  grounded: boolean;
  inWater: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  walkDist: number;
  scaleX: number;
  scaleY: number;
  punchTimer: number; // windup->active->recovery animation
  punchAngle: number;
  hurtTimer: number;
  displayName: string;
  role: Role;
  avatarColor: string;
}

export type EmoteId =
  | 'smile'
  | 'mad'
  | 'cry'
  | 'laugh'
  | 'dance'
  | 'wave'
  | 'love'
  | 'sleep'
  | 'yes'
  | 'no'
  | 'wink'
  | 'troll'
  | 'fp'
  | 'shrug'
  | 'cheer'
  | 'cool'
  | 'omg'
  | 'kiss'
  | 'dab'
  | 'furious'
  | 'afk';

export interface PlayerModFlags {
  fly: boolean;
  ghost: boolean;
  invis: boolean;
  frozen: boolean;
  muted: boolean;
  cursed: boolean;
  speedMult: number;
}

export interface NearbyDoorInfo {
  tx: number;
  ty: number;
  label: string;
  destination: string;
  isMainDoor: boolean;
}

export interface FishCatchEvent {
  id: number;
  fishId: string;
  name: string;
  rarity: number;
  tier: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';
  headline: string;
  weight: number;
  gemsReward: number;
  bonusBlockId?: number;
  bonusBlockCount?: number;
  description: string;
  durationMs: number;
  dramaticRays: boolean;
  worldName?: string;
  globalAnnounce?: boolean;
}

export interface ActiveRemoteInfo {
  tileKey: string;
  tx: number;
  ty: number;
  itemBlockId: number | null;
  itemCount: number;
}

export interface HudSnapshot {
  worldName: string;
  worldTheme: WorldTheme;
  ownerName: string;
  isLocked: boolean;
  tileX: number;
  tileY: number;
  rleRuns: number;
  rleBytes: number;
  rawBytes: number;
  blocksBroken: number;
  blocksPlaced: number;
  nearbyDoor?: NearbyDoorInfo | null;
  activeLockCount?: number;
  activeEmote?: EmoteId | null;
  modFlags?: PlayerModFlags;
  inWater?: boolean;
  hp?: number;
  maxHp?: number;
  isDead?: boolean;
  respawnTimer?: number;
  deathCause?: string;
  fishingState?: 'idle' | 'waiting' | 'bite';
  activeRemote?: ActiveRemoteInfo | null;
}

export interface WorldSummary {
  name: string;
  ownerId: string;
  ownerName: string;
  isLocked: boolean;
  isPublic: boolean;
  theme: WorldTheme;
  width: number;
  height: number;
  source: 'cloud' | 'preset' | 'local';
}
