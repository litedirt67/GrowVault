import {
  AIR_ID,
  canBlockHaveSeed,
  getBlock,
  getBlockIdForSeed,
  getSeedIdForBlock,
  isSeedId,
} from '../assets/blocks/index';
import { getBlockSprite, prebakeBlockAtlas } from '../assets/sprites/blockSpriteCache';
import { soundEngine } from '../assets/audio/soundEngine';
import {
  doesPlayerTouchDrop,
  doesTileOverlapPlayer,
  isWithinReach,
  stepPlayerPhysics,
  TILE_SIZE,
  type MovementInput,
} from './physics';
import { canModerate, hasMinRole, ROLE_META } from './roles';
import { measureWorldStorage } from './worldGen';
import {
  advanceComboStreak,
  computeFruitCount,
  computeHarvestYield,
  computeTreeGrowDurationMs,
  DEFAULT_SAPLING_GROW_MS,
  formatRemainingGrowTime,
  getTreeProgress,
  getTreeStage,
  makeTileKey,
  trySpliceTree,
  type ComboState,
  type PlantedTree,
} from './farming';
import {
  canActorEditTile,
  computeAreaLockTiles,
  getLockBorderColor,
  getLockTileBudget,
  isAreaScopeLock,
  isWorldScopeLock,
  lockTileKey,
  sanitizeAccessName,
  type PlacedLock,
} from './locks';
import {
  findDoorById,
  sanitizeDoorDestination,
  sanitizeDoorId,
  sanitizeDoorLabel,
  type DoorConfig,
} from './doors';
import { getEmoteById } from './commands';
import type { AvatarAccessory } from './shop';
import type {
  EmoteId,
  GamePhase,
  HudSnapshot,
  NearbyDoorInfo,
  PlayerActor,
  PlayerModFlags,
  Role,
  ToolMode,
  WorldData,
  WorldTheme,
} from './types';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

interface WorldDrop {
  id: number;
  kind: 'gem' | 'block';
  blockId?: number;
  amount: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  pickupDelay?: number;
  gemColor?: string;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface TileDamage {
  key: number;
  layer: 'fg' | 'bg';
  hits: number;
  lastHitAt: number;
  flashTimer: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onGainGems: (amount: number) => void;
  onGainBlock: (blockId: number, amount: number) => void;
  onConsumeSelectedBlock: (blockId: number) => boolean;
  onWorldModified: (world: WorldData, reason: string) => void;
  onWorldLockedByBlock: (world: WorldData, blockName: string) => void;
  onSystemMessage: (text: string, kind: 'system' | 'success' | 'warning' | 'error') => void;
  onInspectTile: (tx: number, ty: number, fgId: number, bgId: number) => void;
  onEnterDoor?: (door: DoorConfig, isMainDoor: boolean) => void;
}

interface ThemePalette {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  sunColor: string;
  sunGlow: string;
  cloudColor: string;
  cloudShade: string;
  hillFar: string;
  hillNear: string;
  stars: boolean;
}

const THEME_PALETTES: Record<WorldTheme, ThemePalette> = {
  daylight: {
    skyTop: '#3BA8E0',
    skyMid: '#7DD1F7',
    skyBottom: '#DDF6FF',
    sunColor: '#FFF7C2',
    sunGlow: 'rgba(255, 241, 168, 0.35)',
    cloudColor: '#FFFFFF',
    cloudShade: '#D3EEF9',
    hillFar: '#67B8C8',
    hillNear: '#4D9F8B',
    stars: false,
  },
  harvest: {
    skyTop: '#2E9CC4',
    skyMid: '#72C9CE',
    skyBottom: '#F5EFC9',
    sunColor: '#FFE89A',
    sunGlow: 'rgba(255, 224, 120, 0.34)',
    cloudColor: '#FFFDF5',
    cloudShade: '#E2E9D8',
    hillFar: '#6BA98A',
    hillNear: '#4B8E64',
    stars: false,
  },
  sunset: {
    skyTop: '#312A5B',
    skyMid: '#C0565B',
    skyBottom: '#F9C478',
    sunColor: '#FFE599',
    sunGlow: 'rgba(253, 186, 116, 0.42)',
    cloudColor: '#FFE2C2',
    cloudShade: '#D38B7D',
    hillFar: '#5D4063',
    hillNear: '#3E2D4C',
    stars: true,
  },
  night: {
    skyTop: '#0B1526',
    skyMid: '#152B49',
    skyBottom: '#26466D',
    sunColor: '#E2E8F0',
    sunGlow: 'rgba(186, 230, 253, 0.25)',
    cloudColor: '#334E6F',
    cloudShade: '#1F3550',
    hillFar: '#1A2D46',
    hillNear: '#122236',
    stars: true,
  },
  crystal: {
    skyTop: '#163A59',
    skyMid: '#2B7A9E',
    skyBottom: '#B5F2F8',
    sunColor: '#E0FCFF',
    sunGlow: 'rgba(103, 232, 249, 0.38)',
    cloudColor: '#ECFEFF',
    cloudShade: '#A5E3EE',
    hillFar: '#39779B',
    hillNear: '#26597A',
    stars: true,
  },
};

const MAX_PARTICLES = 240;

export class GrowVaultEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;
  private resizeObserver: ResizeObserver | null = null;
  private rafId: number | null = null;
  private paceTimerId: number | null = null;
  private destroyed = false;
  private lastFrameTime = 0;
  private cachedSkyGrad: CanvasGradient | null = null;
  private cachedSkyKey = '';
  private worldCacheCanvas: HTMLCanvasElement | null = null;
  private worldCacheCtx: CanvasRenderingContext2D | null = null;
  private worldCacheDirty = true;

  private viewW = 1280;
  private viewH = 720;
  private dpr = 1;
  private zoom = 1.45;

  private phase: GamePhase = 'title';
  private world: WorldData;
  private actorId = 'guest_local';
  private player: PlayerActor;

  private toolMode: ToolMode = 'fist';
  private selectedBlockId: number | null = null;
  private inputBlockedByUi = false;

  // Camera & juice
  private camX = 0;
  private camY = 0;
  private titleTime = 0;
  private elapsedTime = 0;
  private hitstopTimer = 0;
  private trauma = 0;

  // Input state (V2.02: latched jumpQueued prevents swallowed fast taps / hitstop lag!)
  private keysHeld = new Set<string>();
  private touchState = { left: false, right: false, jump: false, down: false, action: false };
  private jumpWasHeld = false;
  private jumpQueued = false;
  private pointerDown = false;
  private activeCanvasPointerId: number | null = null;
  private pointerButton = 0;
  private pointerClientX = 0;
  private pointerClientY = 0;
  private pointerInside = false;
  private hoverTileX = -1;
  private hoverTileY = -1;
  private actionCooldown = 0;

  // V2.02 Emotes, floating Growtopia chat bubbles & Moderator/Admin state flags
  private activeEmote: EmoteId | null = null;
  private activeEmoteTimer = 0;
  private emoteParticleAccum = 0;
  private speechBubbleText = '';
  private speechBubbleTimer = 0;
  private modFlags: PlayerModFlags = {
    fly: false,
    ghost: false,
    invis: false,
    frozen: false,
    muted: false,
    cursed: false,
    speedMult: 1,
  };

  // Tile damage map, pooled particles, drops, floating labels
  private damageMap = new Map<number, TileDamage>();
  private particles: Particle[] = [];
  private particleCursor = 0;
  private drops: WorldDrop[] = [];
  private nextDropId = 1;
  private floatingTexts: FloatingText[] = [];

  // Discrete counters & throttled HUD sync
  private blocksBroken = 0;
  private blocksPlaced = 0;
  private lastHudPushAt = 0;
  private lastTileX = -1;
  private lastTileY = -1;
  private cachedStorage = { rleRuns: 0, rleBytes: 0, rawBytes: 0 };

  // V2 / V2.01: live tree farming, area/world locks, linked doors, combo streak, avatar accessory & signboards
  private plantedTrees = new Map<string, PlantedTree>();
  private placedLocks = new Map<string, PlacedLock>();
  private doors = new Map<string, DoorConfig>();
  private doorOpenMap = new Map<string, number>();
  private lastInWater = false;
  private doorEnterCooldown = 0;
  private lastNearbyDoorKey = '';
  private combo: ComboState = { count: 0, lastBreakAtMs: 0 };
  private avatarAccessory: AvatarAccessory = 'none';
  private signs: Record<string, string> = {};

  // Precomputed ambient clouds, stars & feather-light V2 weather motes (zero GC)
  private clouds = Array.from({ length: 9 }, (_, i) => ({
    x: i * 260 + (i % 3) * 45,
    y: 42 + (i % 4) * 38,
    w: 96 + (i % 3) * 44,
    speed: 8 + (i % 4) * 4,
  }));
  private stars = Array.from({ length: 42 }, (_, i) => ({
    nx: ((i * 73 + 19) % 100) / 100,
    ny: ((i * 41 + 11) % 52) / 100,
    phase: i * 0.7,
    size: i % 5 === 0 ? 3 : 2,
  }));
  private motes = Array.from({ length: 18 }, (_, i) => ({
    nx: ((i * 59 + 7) % 100) / 100,
    ny: ((i * 37 + 13) % 90) / 100,
    phase: i * 1.13,
    speed: 0.015 + (i % 4) * 0.008,
    size: i % 3 === 0 ? 3 : 2,
  }));

  constructor(canvas: HTMLCanvasElement, initialWorld: WorldData, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    this.ctx = ctx;
    this.callbacks = callbacks;
    this.world = initialWorld;

    prebakeBlockAtlas();

    // Pre-allocate zero-GC particle ring buffer
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 4,
        color: '#ffffff',
        life: 0,
        maxLife: 0.4,
        gravity: 400,
      });
    }

    this.player = {
      x: initialWorld.spawnX * TILE_SIZE + 5,
      y: initialWorld.spawnY * TILE_SIZE + 2,
      vx: 0,
      vy: 0,
      w: 22,
      h: 28,
      facing: 1,
      grounded: true,
      inWater: false,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      walkDist: 0,
      scaleX: 1,
      scaleY: 1,
      punchTimer: 0,
      punchAngle: 0,
      hurtTimer: 0,
      displayName: 'GuestBuilder',
      role: 'player',
      avatarColor: '#2563EB',
    };

    this.scanWorldEntities(true);
    this.refreshStorageMetrics();
    this.initWorldCache();
    this.snapCameraToPlayer();
    this.bindEvents();
    this.updateCanvasSize();
    this.pushHud(true);
    this.startLoop();
  }

  private scanWorldEntities(seedDefaultDoors: boolean): void {
    this.plantedTrees.clear();
    this.placedLocks.clear();
    this.doorOpenMap.clear();
    if (seedDefaultDoors) {
      this.doors.clear();
    }

    const nowMs = Date.now();
    // 1. Scan foreground for seed trees & locks
    const areaLockCoords: Array<{ tx: number; ty: number; id: number }> = [];
    for (let ty = 0; ty < this.world.height; ty++) {
      const row = ty * this.world.width;
      for (let tx = 0; tx < this.world.width; tx++) {
        const fgId = this.world.fg[row + tx];
        if (fgId === AIR_ID) continue;

        if (isSeedId(fgId)) {
          const parentId = getBlockIdForSeed(fgId);
          if (parentId) {
            const tileKey = makeTileKey(tx, ty);
            const dur = computeTreeGrowDurationMs(parentId);
            this.plantedTrees.set(tileKey, {
              tileKey,
              tx,
              ty,
              blockId: parentId,
              // Pre-existing trees in world start mature & fruiting!
              plantedAtMs: nowMs - dur - 1000,
              growDurationMs: dur,
              fruitCount: computeFruitCount(tx, ty, parentId),
            });
          }
          continue;
        }

        const def = getBlock(fgId);
        if (def?.isLock) {
          if (isWorldScopeLock(fgId)) {
            const key = lockTileKey(tx, ty);
            this.placedLocks.set(key, {
              tileKey: key,
              tx,
              ty,
              blockId: fgId,
              ownerId: this.world.ownerId,
              ownerName: this.world.ownerName,
              isPublic: !this.world.isLocked || this.world.isPublic,
              ignoreEmptyAir: false,
              accessList: [],
              tiles: [],
            });
          } else if (isAreaScopeLock(fgId)) {
            areaLockCoords.push({ tx, ty, id: fgId });
          }
        }
      }
    }

    for (const item of areaLockCoords) {
      const key = lockTileKey(item.tx, item.ty);
      const budget = getLockTileBudget(item.id);
      const tiles = computeAreaLockTiles(
        this.world,
        item.tx,
        item.ty,
        budget,
        false,
        this.placedLocks.values()
      );
      this.placedLocks.set(key, {
        tileKey: key,
        tx: item.tx,
        ty: item.ty,
        blockId: item.id,
        ownerId: this.world.ownerId,
        ownerName: this.world.ownerName,
        isPublic: false,
        ignoreEmptyAir: false,
        accessList: [],
        tiles,
      });
    }

    // 2. Seed intuitive demo linked doors for built-in showcase worlds
    if (seedDefaultDoors) {
      if (this.world.name === 'START') {
        this.registerDoorIfPresent(22, 17, { label: 'VAULT', doorId: 'HOUSE', destination: '', isPublic: true });
        this.registerDoorIfPresent(28, 17, { label: 'FARM', doorId: 'TOFARM', destination: 'FARM', isPublic: true });
        this.registerDoorIfPresent(36, 17, { label: 'BUYWL', doorId: 'TOBUY', destination: 'BUYWL', isPublic: true });
        this.registerDoorIfPresent(39, 17, { label: 'SKY PORTAL', doorId: 'TOSKY', destination: 'SKY', isPublic: true });
      }
    }
  }

  private registerDoorIfPresent(
    tx: number,
    ty: number,
    cfg: { label: string; doorId: string; destination: string; isPublic: boolean }
  ): void {
    if (tx < 0 || tx >= this.world.width || ty < 0 || ty >= this.world.height) return;
    const fgId = this.world.fg[ty * this.world.width + tx];
    if (!getBlock(fgId)?.isDoor) return;
    const key = makeTileKey(tx, ty);
    this.doors.set(key, {
      tileKey: key,
      tx,
      ty,
      label: sanitizeDoorLabel(cfg.label),
      doorId: sanitizeDoorId(cfg.doorId),
      destination: sanitizeDoorDestination(cfg.destination),
      isPublic: cfg.isPublic,
    });
  }

  private initWorldCache(): void {
    const nativeW = this.world.width * 16;
    const nativeH = this.world.height * 16;
    if (!this.worldCacheCanvas) {
      this.worldCacheCanvas = document.createElement('canvas');
      this.worldCacheCtx = this.worldCacheCanvas.getContext('2d');
    }
    if (
      this.worldCacheCanvas.width !== nativeW ||
      this.worldCacheCanvas.height !== nativeH
    ) {
      this.worldCacheCanvas.width = nativeW;
      this.worldCacheCanvas.height = nativeH;
    }
    this.worldCacheDirty = true;
    this.rebuildWorldCache();
  }

  private paintCachedTile(tx: number, ty: number): void {
    const wctx = this.worldCacheCtx;
    if (!wctx) return;
    if (tx < 0 || tx >= this.world.width || ty < 0 || ty >= this.world.height) return;
    const px = tx * 16;
    const py = ty * 16;
    wctx.clearRect(px, py, 16, 16);

    const idx = ty * this.world.width + tx;
    const bgId = this.world.bg[idx];
    if (bgId !== AIR_ID) {
      const sp = getBlockSprite(bgId);
      if (sp) wctx.drawImage(sp, px, py);
      wctx.fillStyle = 'rgba(10, 16, 24, 0.18)';
      wctx.fillRect(px, py, 16, 16);
    }

    const fgId = this.world.fg[idx];
    // Planted seed trees, animated liquids (#34 Lava, #36 Water, #117 Acid) & pass-through doors render live!
    const isDynamicTile =
      isSeedId(fgId) || fgId === 34 || fgId === 36 || fgId === 117 || getBlock(fgId)?.isDoor === true;
    if (fgId !== AIR_ID && !isDynamicTile) {
      const sp = getBlockSprite(fgId);
      if (sp) wctx.drawImage(sp, px, py);
    }

    // Contact shadow cast by a solid tile directly above empty space
    if (fgId === AIR_ID && ty > 0) {
      const aboveId = this.world.fg[idx - this.world.width];
      if (aboveId !== AIR_ID && getBlock(aboveId)?.collision === 'solid') {
        wctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
        wctx.fillRect(px, py, 16, 2);
      }
    }
  }

  private rebuildWorldCache(): void {
    if (!this.worldCacheCtx || !this.worldCacheCanvas) return;
    this.worldCacheCtx.imageSmoothingEnabled = false;
    this.worldCacheCtx.clearRect(
      0,
      0,
      this.worldCacheCanvas.width,
      this.worldCacheCanvas.height
    );
    for (let ty = 0; ty < this.world.height; ty++) {
      for (let tx = 0; tx < this.world.width; tx++) {
        this.paintCachedTile(tx, ty);
      }
    }
    this.worldCacheDirty = false;
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.paceTimerId !== null) {
      window.clearTimeout(this.paceTimerId);
      this.paceTimerId = null;
    }
    this.resizeObserver?.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.clearInputs);
    document.removeEventListener('visibilitychange', this.clearInputs);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    this.clearInputs();
    if (phase === 'playing') {
      this.snapCameraToPlayer();
    }
  }

  public setInputBlocked(blocked: boolean): void {
    this.inputBlockedByUi = blocked;
    if (blocked) {
      this.clearInputs();
    }
  }

  public setPlayerIdentity(id: string, displayName: string, role: Role, avatarColor: string): void {
    this.actorId = id;
    this.player.displayName = displayName.slice(0, 24) || 'Player';
    this.player.role = role;
    this.player.avatarColor = avatarColor || '#2563EB';
  }

  public setAvatarAccessory(accessory: AvatarAccessory): void {
    this.avatarAccessory = accessory;
  }

  public setSigns(signs: Record<string, string>): void {
    this.signs = { ...signs };
  }

  public setSignText(tx: number, ty: number, text: string): void {
    const key = makeTileKey(tx, ty);
    if (!text.trim()) {
      delete this.signs[key];
    } else {
      this.signs[key] = text.trim().slice(0, 60);
    }
  }

  public getSignText(tx: number, ty: number): string {
    return this.signs[makeTileKey(tx, ty)] ?? '';
  }

  public getSigns(): Record<string, string> {
    return { ...this.signs };
  }

  public getTreeInfo(tx: number, ty: number): {
    progress: number;
    stage: 'seed' | 'sprout' | 'mature';
    blockId: number;
    remainingText: string;
    spliced: boolean;
    fruitCount: number;
  } {
    const tree = this.plantedTrees.get(makeTileKey(tx, ty));
    if (!tree) {
      return {
        progress: 1,
        stage: 'mature',
        blockId: 32,
        remainingText: 'READY!',
        spliced: false,
        fruitCount: 2,
      };
    }
    const now = Date.now();
    return {
      progress: getTreeProgress(tree, now),
      stage: getTreeStage(tree, now),
      blockId: tree.blockId,
      remainingText: formatRemainingGrowTime(tree, now),
      spliced: Boolean(tree.spliced),
      fruitCount: tree.fruitCount ?? computeFruitCount(tx, ty, tree.blockId),
    };
  }

  public getLockAt(tx: number, ty: number): PlacedLock | null {
    const lk = this.placedLocks.get(lockTileKey(tx, ty));
    if (!lk) return null;
    return { ...lk, accessList: [...lk.accessList], tiles: [...lk.tiles] };
  }

  public getLocks(): PlacedLock[] {
    return Array.from(this.placedLocks.values()).map((lk) => ({
      ...lk,
      accessList: [...lk.accessList],
      tiles: [...lk.tiles],
    }));
  }

  public updateLockConfig(
    tx: number,
    ty: number,
    patch: {
      isPublic?: boolean;
      ignoreEmptyAir?: boolean;
      accessList?: string[];
      reapply?: boolean;
    }
  ): PlacedLock | null {
    const key = lockTileKey(tx, ty);
    const existing = this.placedLocks.get(key);
    if (!existing) return null;

    if (typeof patch.isPublic === 'boolean') existing.isPublic = patch.isPublic;
    if (typeof patch.ignoreEmptyAir === 'boolean') existing.ignoreEmptyAir = patch.ignoreEmptyAir;
    if (Array.isArray(patch.accessList)) {
      const seen = new Set<string>();
      const cleaned: string[] = [];
      for (const raw of patch.accessList) {
        const clean = sanitizeAccessName(raw);
        if (!clean) continue;
        const low = clean.toLowerCase();
        if (seen.has(low)) continue;
        seen.add(low);
        cleaned.push(clean);
        if (cleaned.length >= 24) break;
      }
      existing.accessList = cleaned;
    }
    if (isAreaScopeLock(existing.blockId) && (patch.reapply || typeof patch.ignoreEmptyAir === 'boolean')) {
      const budget = getLockTileBudget(existing.blockId);
      existing.tiles = computeAreaLockTiles(
        this.world,
        tx,
        ty,
        budget,
        existing.ignoreEmptyAir,
        this.placedLocks.values()
      );
      this.spawnBurst((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE, '#7DD3FC', 12, 120);
      this.addFloatingText(
        (tx + 0.5) * TILE_SIZE,
        ty * TILE_SIZE - 8,
        `Re-apply: ${existing.tiles.length} tile`,
        '#BAE6FD'
      );
    }
    if (isWorldScopeLock(existing.blockId) && typeof patch.isPublic === 'boolean') {
      this.world.isPublic = patch.isPublic;
      this.world.dirty = true;
      this.callbacks.onWorldModified(this.world, 'lock_config');
    }
    this.pushHud(true);
    return { ...existing, accessList: [...existing.accessList], tiles: [...existing.tiles] };
  }

  public getDoorAt(tx: number, ty: number): DoorConfig {
    const key = makeTileKey(tx, ty);
    const found = this.doors.get(key);
    if (found) return { ...found };
    return {
      tileKey: key,
      tx,
      ty,
      label: '',
      doorId: '',
      destination: '',
      isPublic: true,
    };
  }

  public setDoorConfig(
    tx: number,
    ty: number,
    patch: { label: string; doorId: string; destination: string; isPublic: boolean }
  ): DoorConfig {
    const key = makeTileKey(tx, ty);
    const next: DoorConfig = {
      tileKey: key,
      tx,
      ty,
      label: sanitizeDoorLabel(patch.label),
      doorId: sanitizeDoorId(patch.doorId),
      destination: sanitizeDoorDestination(patch.destination),
      isPublic: Boolean(patch.isPublic),
    };
    this.doors.set(key, next);
    this.pushHud(true);
    return { ...next };
  }

  public teleportToDoorId(doorId: string): boolean {
    const found = findDoorById(this.doors.values(), doorId);
    if (!found) return false;
    this.teleportToTile(found.tx, found.ty);
    this.addFloatingText(
      (found.tx + 0.5) * TILE_SIZE,
      found.ty * TILE_SIZE - 10,
      found.label || `:${found.doorId}`,
      '#7CE2F7'
    );
    return true;
  }

  public getNearbyDoor(): NearbyDoorInfo | null {
    const tx = Math.floor((this.player.x + this.player.w * 0.5) / TILE_SIZE);
    const ty = Math.floor((this.player.y + this.player.h * 0.55) / TILE_SIZE);
    if (tx < 0 || tx >= this.world.width || ty < 0 || ty >= this.world.height) return null;
    const fgId = this.world.fg[ty * this.world.width + tx];
    const def = getBlock(fgId);
    if (!def?.isDoor) return null;
    if (fgId === 17) {
      return { tx, ty, label: 'EXIT (Pilih World)', destination: '', isMainDoor: true };
    }
    const cfg = this.doors.get(makeTileKey(tx, ty));
    return {
      tx,
      ty,
      label: cfg?.label || def.name,
      destination: cfg?.destination || '',
      isMainDoor: false,
    };
  }

  public tryEnterNearbyDoor(): boolean {
    if (this.doorEnterCooldown > 0) return false;
    const info = this.getNearbyDoor();
    if (!info) return false;
    const cfg = this.getDoorAt(info.tx, info.ty);
    this.doorEnterCooldown = 0.55;
    soundEngine.play('command');
    this.callbacks.onEnterDoor?.(cfg, info.isMainDoor);
    return true;
  }

  /**
   * Drop an item from player's Growtopia backpack directly into mid-air (NO gravity!).
   */
  public dropItemFromPlayer(blockId: number, amount: number): void {
    const qty = Math.max(1, Math.floor(amount));
    const px = this.player.x + this.player.w * 0.5 + this.player.facing * (TILE_SIZE * 1.35);
    const py = this.player.y + this.player.h * 0.45;
    const clampedX = Math.max(TILE_SIZE * 0.6, Math.min((this.world.width - 0.6) * TILE_SIZE, px));
    const clampedY = Math.max(TILE_SIZE * 0.6, Math.min((this.world.height - 1.2) * TILE_SIZE, py));
    this.drops.push({
      id: this.nextDropId++,
      kind: 'block',
      blockId,
      amount: qty,
      x: clampedX,
      y: clampedY,
      vx: this.player.facing * 56,
      vy: (Math.random() - 0.5) * 14,
      age: 0,
      pickupDelay: 1.6,
    });
    const def = getBlock(blockId);
    this.addFloatingText(clampedX, clampedY - 12, `Drop ${qty}x ${def?.name ?? ''}`, '#BAE6FD');
    soundEngine.play('place');
  }

  public renderMinimap(target: HTMLCanvasElement): void {
    const mctx = target.getContext('2d');
    if (!mctx) return;
    const pal = THEME_PALETTES[this.world.theme] || THEME_PALETTES.daylight;
    mctx.fillStyle = pal.skyMid;
    mctx.fillRect(0, 0, target.width, target.height);
    if (this.worldCacheDirty) {
      this.rebuildWorldCache();
    }
    if (this.worldCacheCanvas) {
      mctx.imageSmoothingEnabled = false;
      mctx.drawImage(this.worldCacheCanvas, 0, 0, target.width, target.height);
    }
    // Paint dynamic liquids & doors onto minimap since they are drawn live in main viewport
    const tw = Math.max(1, Math.ceil(target.width / this.world.width));
    const th = Math.max(1, Math.ceil(target.height / this.world.height));
    for (let ty = 0; ty < this.world.height; ty++) {
      const row = ty * this.world.width;
      const my = Math.floor((ty / this.world.height) * target.height);
      for (let tx = 0; tx < this.world.width; tx++) {
        const id = this.world.fg[row + tx];
        if (id === 34) {
          mctx.fillStyle = '#F97316';
          mctx.fillRect(Math.floor((tx / this.world.width) * target.width), my, tw, th);
        } else if (id === 36) {
          mctx.fillStyle = '#0EA5E9';
          mctx.fillRect(Math.floor((tx / this.world.width) * target.width), my, tw, th);
        } else if (id === 117) {
          mctx.fillStyle = '#84CC16';
          mctx.fillRect(Math.floor((tx / this.world.width) * target.width), my, tw, th);
        } else if (id !== AIR_ID && getBlock(id)?.isDoor) {
          mctx.fillStyle = '#FDE047';
          mctx.fillRect(Math.floor((tx / this.world.width) * target.width), my, tw, th);
        }
      }
    }
    const sx = (this.world.spawnX / this.world.width) * target.width;
    const sy = (this.world.spawnY / this.world.height) * target.height;
    mctx.fillStyle = '#38BDF8';
    mctx.fillRect(Math.round(sx) - 1, Math.round(sy) - 2, 3, 4);

    const px = ((this.player.x + this.player.w * 0.5) / (this.world.width * TILE_SIZE)) * target.width;
    const py = ((this.player.y + this.player.h * 0.5) / (this.world.height * TILE_SIZE)) * target.height;
    mctx.fillStyle = '#08141C';
    mctx.fillRect(Math.round(px) - 3, Math.round(py) - 3, 6, 6);
    mctx.fillStyle = '#FACC15';
    mctx.fillRect(Math.round(px) - 2, Math.round(py) - 2, 4, 4);
  }

  public setTool(mode: ToolMode, blockId: number | null): void {
    this.toolMode = mode;
    this.selectedBlockId = blockId;
  }

  public setTouchInput(patch: Partial<typeof this.touchState>): void {
    // Latch rising edge synchronously so ultra-short touch taps NEVER get dropped between frames!
    if (patch.jump === true && !this.touchState.jump) {
      this.jumpQueued = true;
    }
    Object.assign(this.touchState, patch);
  }

  public triggerEmote(emote: EmoteId, speech?: string): void {
    const def = getEmoteById(emote);
    this.activeEmote = emote;
    this.activeEmoteTimer = def?.durationSec ?? 3.6;
    this.emoteParticleAccum = 0;
    const cx = this.player.x + this.player.w * 0.5;
    const cy = this.player.y + 4;
    this.spawnBurst(cx, cy, def?.particleColor ?? '#FDE047', 8, 95);
    if (speech) {
      this.showSpeechBubble(speech);
    } else if (def) {
      this.addFloatingText(cx, cy - 18, def.symbol, def.color);
    }
    this.pushHud(true);
  }

  public showSpeechBubble(text: string): void {
    const clean = text.trim().slice(0, 72);
    if (!clean) return;
    this.speechBubbleText = clean;
    this.speechBubbleTimer = Math.max(3.6, Math.min(7.5, 2.4 + clean.length * 0.08));
  }

  public getModFlags(): PlayerModFlags {
    return { ...this.modFlags };
  }

  public toggleModFlag(flag: 'fly' | 'ghost' | 'invis'): boolean {
    this.modFlags = { ...this.modFlags, [flag]: !this.modFlags[flag] };
    const active = this.modFlags[flag];
    const cx = this.player.x + this.player.w * 0.5;
    const cy = this.player.y;
    const label =
      flag === 'fly'
        ? active ? 'MOD FLY ON' : 'MOD FLY OFF'
        : flag === 'ghost'
        ? active ? 'GHOST NOCLIP ON' : 'GHOST OFF'
        : active ? 'INVIS ON' : 'INVIS OFF';
    this.addFloatingText(cx, cy - 12, label, active ? '#7CE2F7' : '#CBD5E1');
    this.spawnBurst(cx, cy + 12, active ? '#38BDF8' : '#94A3B8', 8, 90);
    this.pushHud(true);
    return active;
  }

  public setModFlags(patch: Partial<PlayerModFlags>): void {
    this.modFlags = { ...this.modFlags, ...patch };
    this.pushHud(true);
  }

  public setSpeedMultiplier(mult: number): void {
    const safe = Math.max(0.5, Math.min(3, mult));
    this.modFlags = { ...this.modFlags, speedMult: safe };
    this.addFloatingText(this.player.x + 11, this.player.y - 10, `Speed ${safe}x`, '#6EE7B7');
    this.pushHud(true);
  }

  public healPlayer(): void {
    this.modFlags = { ...this.modFlags, frozen: false, muted: false, cursed: false };
    this.player.hurtTimer = 0;
    this.spawnBurst(this.player.x + 11, this.player.y + 10, '#34D399', 12, 110);
    this.addFloatingText(this.player.x + 11, this.player.y - 12, '✨ HEALED!', '#6EE7B7');
    this.pushHud(true);
  }

  public growAllTrees(): number {
    let count = 0;
    const pastMs = Date.now() - 1000 * 60 * 60 * 24;
    for (const tree of this.plantedTrees.values()) {
      tree.plantedAtMs = pastMs;
      count += 1;
      this.spawnBurst((tree.tx + 0.5) * TILE_SIZE, tree.ty * TILE_SIZE, '#FDE047', 4, 70);
    }
    if (count > 0) {
      soundEngine.play('gem');
      this.addFloatingText(this.player.x + 11, this.player.y - 14, `${count} Pohon Matang!`, '#A7F3D0');
    }
    return count;
  }

  public clearAllDrops(): number {
    const count = this.drops.length;
    this.drops = [];
    if (count > 0) {
      this.addFloatingText(this.player.x + 11, this.player.y - 12, `-${count} Drop`, '#BAE6FD');
    }
    return count;
  }

  public fillBackgroundUpper(blockId: number): number {
    const def = getBlock(blockId);
    if (!def || def.layer !== 'background') return 0;
    const maxRow = Math.min(this.world.height - 2, this.world.spawnY + 1);
    let filled = 0;
    for (let y = 2; y <= maxRow; y++) {
      for (let x = 0; x < this.world.width; x++) {
        this.world.bg[y * this.world.width + x] = blockId;
        filled += 1;
      }
    }
    this.worldCacheDirty = true;
    this.world.dirty = true;
    this.refreshStorageMetrics();
    this.pushHud(true);
    return filled;
  }

  public setSpawnAtPlayer(): { tx: number; ty: number } {
    const tx = Math.max(1, Math.min(this.world.width - 2, Math.floor((this.player.x + this.player.w * 0.5) / TILE_SIZE)));
    const ty = Math.max(2, Math.min(this.world.height - 3, Math.floor((this.player.y + this.player.h - 4) / TILE_SIZE)));
    this.world.spawnX = tx;
    this.world.spawnY = ty;
    this.world.dirty = true;
    this.addFloatingText((tx + 0.5) * TILE_SIZE, ty * TILE_SIZE - 10, `Spawn (${tx},${ty})`, '#FEF08A');
    return { tx, ty };
  }

  public unlockAllLocks(): number {
    const count = this.placedLocks.size;
    this.placedLocks.clear();
    this.world.isLocked = false;
    this.world.isPublic = true;
    this.world.dirty = true;
    this.pushHud(true);
    return count;
  }

  public inspectWorldStats(): {
    solidBlocks: number;
    trees: number;
    locks: number;
    doors: number;
    drops: number;
    rleBytes: number;
    rawBytes: number;
  } {
    let solidBlocks = 0;
    for (let i = 0; i < this.world.fg.length; i++) {
      if (this.world.fg[i] !== AIR_ID) solidBlocks += 1;
    }
    return {
      solidBlocks,
      trees: this.plantedTrees.size,
      locks: this.placedLocks.size,
      doors: this.doors.size,
      drops: this.drops.length,
      rleBytes: this.cachedStorage.rleBytes,
      rawBytes: this.cachedStorage.rawBytes,
    };
  }

  public getWorld(): WorldData {
    return this.world;
  }

  public loadWorld(world: WorldData, preservePosition: boolean = false): void {
    this.world = world;
    this.damageMap.clear();
    if (!preservePosition) {
      this.drops = [];
      this.signs =
        world.name === 'START'
          ? { '29,17': 'GrowVault V2.02 · /emotes, /help, Splice 2 Seed! Wrench [E]' }
          : world.name === 'BUYWL'
          ? { '14,17': 'Vending WL/DL · Tukar 100 WL -> /dl' }
          : {};
      this.respawnPlayer();
    }
    this.scanWorldEntities(!preservePosition);
    this.initWorldCache();
    this.refreshStorageMetrics();
    this.pushHud(true);
  }

  public updateWorldTilesExternal(world: WorldData): void {
    this.world = world;
    this.scanWorldEntities(false);
    this.initWorldCache();
    this.refreshStorageMetrics();
    this.pushHud(true);
  }

  public respawnPlayer(): void {
    this.player.x = this.world.spawnX * TILE_SIZE + (TILE_SIZE - this.player.w) * 0.5;
    this.player.y = this.world.spawnY * TILE_SIZE + (TILE_SIZE - this.player.h) - 1;
    this.player.vx = 0;
    this.player.vy = 0;
    this.snapCameraToPlayer();
    this.spawnBurst(
      this.player.x + this.player.w * 0.5,
      this.player.y + this.player.h * 0.5,
      '#67E8F9',
      14,
      140
    );
  }

  public teleportToTile(tileX: number, tileY: number): void {
    const safeX = Math.max(1, Math.min(this.world.width - 2, Math.floor(tileX)));
    const safeY = Math.max(1, Math.min(this.world.height - 3, Math.floor(tileY)));
    this.player.x = safeX * TILE_SIZE + (TILE_SIZE - this.player.w) * 0.5;
    this.player.y = safeY * TILE_SIZE + (TILE_SIZE - this.player.h) - 1;
    this.player.vx = 0;
    this.player.vy = 0;
    this.spawnBurst(
      this.player.x + this.player.w * 0.5,
      this.player.y + this.player.h * 0.5,
      '#FDE68A',
      16,
      160
    );
    this.pushHud(true);
  }

  public setWorldLock(locked: boolean, ownerId?: string, ownerName?: string): void {
    this.world.isLocked = locked;
    if (ownerId) this.world.ownerId = ownerId;
    if (ownerName) this.world.ownerName = ownerName;
    this.world.dirty = true;
    this.callbacks.onWorldModified(this.world, locked ? 'lock' : 'unlock');
    this.pushHud(true);
  }

  public setWorldTheme(theme: WorldTheme): void {
    this.world.theme = theme;
    this.world.dirty = true;
    this.callbacks.onWorldModified(this.world, 'theme');
    this.pushHud(true);
  }

  public clearWorldSurface(): void {
    const groundY = 18;
    for (let y = 0; y < groundY; y++) {
      for (let x = 0; x < this.world.width; x++) {
        if (x === this.world.spawnX && y === this.world.spawnY) {
          this.world.fg[y * this.world.width + x] = 17;
        } else {
          this.world.fg[y * this.world.width + x] = AIR_ID;
          this.world.bg[y * this.world.width + x] = AIR_ID;
        }
      }
    }
    this.world.fg[groundY * this.world.width + this.world.spawnX] = 4;
    this.world.dirty = true;
    this.damageMap.clear();
    this.rebuildWorldCache();
    this.refreshStorageMetrics();
    this.callbacks.onWorldModified(this.world, 'clear');
    this.pushHud(true);
  }

  public triggerPunchAhead(): void {
    const cx = Math.floor((this.player.x + this.player.w * 0.5) / TILE_SIZE);
    const cy = Math.floor((this.player.y + this.player.h * 0.5) / TILE_SIZE);
    const targetX = cx + this.player.facing;
    this.interactTile(targetX, cy, false);
  }

  private refreshStorageMetrics(): void {
    const m = measureWorldStorage(this.world);
    this.cachedStorage = { rleRuns: m.rleRuns, rleBytes: m.rleBytes, rawBytes: m.rawBytes };
  }

  private bindEvents(): void {
    this.resizeObserver = new ResizeObserver(() => this.updateCanvasSize());
    if (this.canvas.parentElement) {
      this.resizeObserver.observe(this.canvas.parentElement);
    }

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.clearInputs);
    document.addEventListener('visibilitychange', this.clearInputs);

    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerleave', this.handlePointerLeave);
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);
  }

  private updateCanvasSize(): void {
    const parent = this.canvas.parentElement;
    const rect = parent ? parent.getBoundingClientRect() : this.canvas.getBoundingClientRect();
    this.viewW = Math.max(320, Math.floor(rect.width || window.innerWidth));
    this.viewH = Math.max(240, Math.floor(rect.height || window.innerHeight));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.floor(this.viewW * this.dpr);
    this.canvas.height = Math.floor(this.viewH * this.dpr);
    const isPortrait = this.viewW < this.viewH;
    const isShortLandscape = this.viewW > this.viewH && this.viewH <= 460;
    if (isPortrait) {
      this.zoom = Math.max(0.95, Math.min(1.26, this.viewW / 320));
    } else if (isShortLandscape) {
      this.zoom = Math.max(0.88, Math.min(1.18, this.viewH / 335));
    } else {
      this.zoom = this.viewW < 1080 ? 1.3 : 1.48;
    }
  }

  private clearInputs = (): void => {
    this.keysHeld.clear();
    this.pointerDown = false;
    this.activeCanvasPointerId = null;
    this.jumpQueued = false;
    this.jumpWasHeld = false;
    this.touchState.left = false;
    this.touchState.right = false;
    this.touchState.jump = false;
    this.touchState.down = false;
    this.touchState.action = false;
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (this.phase !== 'playing' || this.inputBlockedByUi) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat && (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp')) {
      this.jumpQueued = true;
    }
    this.keysHeld.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing' || this.inputBlockedByUi) return;
    // Ignore secondary pointers when a canvas drag is already active (multi-touch buttons call stopPropagation)
    if (this.activeCanvasPointerId !== null && this.activeCanvasPointerId !== e.pointerId) return;
    this.activeCanvasPointerId = e.pointerId;
    this.pointerDown = true;
    this.pointerButton = e.button;
    this.pointerClientX = e.clientX;
    this.pointerClientY = e.clientY;
    this.pointerInside = true;
    this.updateHoverTile();
    this.tryPointerAction(true);
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.activeCanvasPointerId !== null && e.pointerId !== this.activeCanvasPointerId) return;
    this.activeCanvasPointerId = null;
    this.pointerDown = false;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.activeCanvasPointerId !== null && e.pointerId !== this.activeCanvasPointerId) return;
    this.pointerClientX = e.clientX;
    this.pointerClientY = e.clientY;
    this.pointerInside = true;
    this.updateHoverTile();
  };

  private handlePointerLeave = (e: PointerEvent): void => {
    if (this.activeCanvasPointerId !== null && e.pointerId !== this.activeCanvasPointerId) return;
    this.pointerInside = false;
    this.hoverTileX = -1;
    this.hoverTileY = -1;
  };

  private screenToWorld(clientX: number, clientY: number): { wx: number; wy: number } {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const wx = (sx - this.viewW * 0.5) / this.zoom + this.camX;
    const wy = (sy - this.viewH * 0.5) / this.zoom + this.camY;
    return { wx, wy };
  }

  private updateHoverTile(): void {
    if (!this.pointerInside) return;
    const { wx, wy } = this.screenToWorld(this.pointerClientX, this.pointerClientY);
    this.hoverTileX = Math.floor(wx / TILE_SIZE);
    this.hoverTileY = Math.floor(wy / TILE_SIZE);
  }

  private tryPointerAction(isInitialClick: boolean): void {
    if (this.actionCooldown > 0) return;
    this.updateHoverTile();
    const tx = this.hoverTileX;
    const ty = this.hoverTileY;
    if (tx < 0 || tx >= this.world.width || ty < 0 || ty >= this.world.height) return;

    // Right click always acts as quick-punch
    const forcePunch = this.pointerButton === 2;
    this.interactTile(tx, ty, forcePunch, isInitialClick);
  }

  private interactTile(tx: number, ty: number, forcePunch: boolean, isInitialClick: boolean = true): void {
    if (tx < 0 || tx >= this.world.width || ty < 0 || ty >= this.world.height) return;

    const px = this.player.x + this.player.w * 0.5;
    const py = this.player.y + this.player.h * 0.5;
    const targetPxX = (tx + 0.5) * TILE_SIZE;
    const targetPxY = (ty + 0.5) * TILE_SIZE;

    this.player.facing = targetPxX >= px ? 1 : -1;
    this.player.punchAngle = Math.atan2(targetPxY - py, targetPxX - px);

    if (!isWithinReach(this.player, tx, ty, 4.8)) {
      if (isInitialClick) {
        this.addFloatingText(targetPxX, targetPxY - 12, 'Terlalu jauh', '#FDE68A');
      }
      this.actionCooldown = 0.2;
      return;
    }

    const idx = ty * this.world.width + tx;
    const fgId = this.world.fg[idx];
    const bgId = this.world.bg[idx];

    // Wrench inspects any tile even on locked worlds
    if (!forcePunch && this.toolMode === 'wrench') {
      this.callbacks.onInspectTile(tx, ty, fgId, bgId);
      soundEngine.play('command');
      this.actionCooldown = 0.28;
      return;
    }

    // V2.02 Interactive fun feedback when punching Dice (#150), Roulette (#151), or Piano Note (#152)
    if (isInitialClick && (forcePunch || this.toolMode === 'fist')) {
      if (fgId === 150) {
        const roll = Math.floor(Math.random() * 6) + 1;
        this.addFloatingText(targetPxX, targetPxY - 14, `🎲 ${roll}`, '#FEF08A');
        this.callbacks.onSystemMessage(`🎲 ${this.player.displayName} melempar Dice Block → ${roll}!`, 'system');
      } else if (fgId === 151) {
        const spin = Math.floor(Math.random() * 37);
        const col = spin === 0 ? '#34D399' : spin % 2 === 0 ? '#E2E8F0' : '#FCA5A5';
        this.addFloatingText(targetPxX, targetPxY - 14, `🎡 ${spin}`, col);
        this.callbacks.onSystemMessage(`🎡 ${this.player.displayName} memutar Roulette Wheel → ${spin}!`, 'system');
      } else if (fgId === 152) {
        const notes = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
        const note = notes[(tx + ty) % notes.length];
        this.addFloatingText(targetPxX, targetPxY - 14, `♪ ${note}`, '#7CE2F7');
        soundEngine.play('gem');
      }
    }

    // Area Lock & World Lock permission guard
    const fgDefForCheck = fgId !== AIR_ID ? getBlock(fgId) : undefined;
    const isBreakingLock =
      Boolean(fgDefForCheck?.isLock) &&
      (forcePunch || this.toolMode === 'fist' || (this.toolMode === 'block' && fgId !== AIR_ID));
    const perm = canActorEditTile(
      this.world,
      tx,
      ty,
      this.actorId,
      this.player.displayName,
      this.player.role,
      this.placedLocks,
      isBreakingLock
    );
    if (!perm.allowed) {
      if (isInitialClick) {
        soundEngine.play('error');
        const label = perm.lock ? `Lock: ${perm.lock.ownerName}` : `Dikunci: ${this.world.ownerName}`;
        this.addFloatingText(targetPxX, targetPxY - 10, label, '#FCA5A5');
        this.callbacks.onSystemMessage(
          perm.reason ||
            `World ${this.world.name} dikunci oleh ${this.world.ownerName}. Gunakan /world NAMA untuk ke world milikmu.`,
          'warning'
        );
      }
      this.actionCooldown = 0.3;
      return;
    }

    // Place block / seed mode (including live Growtopia Seed A + Seed B splicing!)
    if (!forcePunch && this.toolMode === 'block' && this.selectedBlockId !== null) {
      const def = getBlock(this.selectedBlockId);
      if (def) {
        // Live in-world Seed Splicing when planting a seed onto an existing seed tree!
        if (def.isSeed && def.seedOf && isSeedId(fgId)) {
          const existingParentId = getBlockIdForSeed(fgId);
          if (existingParentId && existingParentId !== def.seedOf) {
            const splicedTargetId = trySpliceTree(existingParentId, def.seedOf);
            if (splicedTargetId) {
              const targetSeedId = getSeedIdForBlock(splicedTargetId);
              const targetDef = getBlock(splicedTargetId);
              if (targetDef && targetSeedId !== null && getBlock(targetSeedId)) {
                if (!this.callbacks.onConsumeSelectedBlock(def.id)) {
                  this.actionCooldown = 0.2;
                  return;
                }
                const dur = computeTreeGrowDurationMs(splicedTargetId);
                const tileKey = makeTileKey(tx, ty);
                this.world.fg[idx] = targetSeedId;
                this.plantedTrees.set(tileKey, {
                  tileKey,
                  tx,
                  ty,
                  blockId: splicedTargetId,
                  plantedAtMs: Date.now(),
                  growDurationMs: dur,
                  spliced: true,
                  fruitCount: computeFruitCount(tx, ty, splicedTargetId),
                });
                this.paintCachedTile(tx, ty);
                this.world.dirty = true;
                this.blocksPlaced += 1;
                this.player.punchTimer = 0.18;
                this.spawnBurst(targetPxX, targetPxY - 4, '#FDE047', 18, 155);
                this.spawnBurst(targetPxX, targetPxY - 4, targetDef.baseColor, 10, 120);
                soundEngine.play('gem');
                this.addFloatingText(
                  targetPxX,
                  targetPxY - 18,
                  `SPLICE: ${targetDef.name} Tree!`,
                  '#FEF08A'
                );
                this.callbacks.onSystemMessage(
                  `Berhasil splice pohon baru: ${targetDef.name} Tree (${Math.ceil(dur / 1000)}d)!`,
                  'success'
                );
                this.refreshStorageMetrics();
                this.callbacks.onWorldModified(this.world, 'splice_tree');
                this.pushHud(true);
                this.actionCooldown = 0.25;
                return;
              }
            }
            if (isInitialClick) {
              soundEngine.play('error');
              this.addFloatingText(targetPxX, targetPxY - 14, 'Tidak cocok di-splice', '#FCA5A5');
            }
            this.actionCooldown = 0.28;
            return;
          }
        }

        if (def.layer === 'foreground' && fgId === AIR_ID) {
          // Classic Growtopia rule: seeds & saplings must be planted on a solid/platform tile below
          if (def.isSeed || def.id === 32) {
            const belowTy = ty + 1;
            const belowFg =
              belowTy < this.world.height ? this.world.fg[belowTy * this.world.width + tx] : 4;
            const belowCol = belowFg ? getBlock(belowFg)?.collision : 'none';
            if (belowCol !== 'solid' && belowCol !== 'platform' && belowCol !== 'bounce') {
              if (isInitialClick) {
                this.addFloatingText(targetPxX, targetPxY - 12, 'Tanam di atas blok!', '#FDE68A');
              }
              this.actionCooldown = 0.22;
              return;
            }
          }

          if ((def.collision === 'solid' || def.collision === 'bounce') && doesTileOverlapPlayer(this.player, tx, ty)) {
            this.actionCooldown = 0.14;
            return;
          }
          if (def.isLock && isWorldScopeLock(def.id) && !hasMinRole(this.player.role, 'admin')) {
            let existingWorldLock: PlacedLock | undefined;
            for (const lk of this.placedLocks.values()) {
              if (isWorldScopeLock(lk.blockId) && lk.tileKey !== lockTileKey(tx, ty)) {
                existingWorldLock = lk;
                break;
              }
            }
            if (existingWorldLock) {
              soundEngine.play('error');
              if (isInitialClick) {
                this.addFloatingText(targetPxX, targetPxY - 14, 'World sudah ada WL/DL!', '#FCA5A5');
                this.callbacks.onSystemMessage(
                  `World ini sudah dikunci oleh ${existingWorldLock.ownerName} (${getBlock(existingWorldLock.blockId)?.name ?? 'World Lock'}). Hancurkan lock lama terlebih dahulu sebelum menaruh World Lock baru.`,
                  'warning'
                );
              }
              this.actionCooldown = 0.3;
              return;
            }
          }

          if (!this.callbacks.onConsumeSelectedBlock(def.id)) {
            this.actionCooldown = 0.2;
            return;
          }
          this.world.fg[idx] = def.id;
          if (def.id === 17) {
            this.world.spawnX = tx;
            this.world.spawnY = ty;
          }
          this.paintCachedTile(tx, ty);
          this.paintCachedTile(tx, ty + 1);
          this.world.dirty = true;
          this.blocksPlaced += 1;
          this.player.punchTimer = 0.16;
          this.spawnBurst(targetPxX, targetPxY, def.accentColor, 6, 90);
          soundEngine.play(def.isLock ? 'lock' : 'place');

          // Planting a Growtopia Seed creates a live two-color fruiting tree!
          if (def.isSeed && def.seedOf) {
            const tileKey = makeTileKey(tx, ty);
            const dur = computeTreeGrowDurationMs(def.seedOf);
            this.plantedTrees.set(tileKey, {
              tileKey,
              tx,
              ty,
              blockId: def.seedOf,
              plantedAtMs: Date.now(),
              growDurationMs: dur,
              fruitCount: computeFruitCount(tx, ty, def.seedOf),
            });
            this.addFloatingText(
              targetPxX,
              targetPxY - 14,
              `Tanam (${Math.ceil(dur / 1000)}d)`,
              '#6EE7B7'
            );
          } else if (def.id === 32) {
            // Gem Sapling keeps classic 18s growth loop
            const tileKey = makeTileKey(tx, ty);
            this.plantedTrees.set(tileKey, {
              tileKey,
              tx,
              ty,
              blockId: 32,
              plantedAtMs: Date.now(),
              growDurationMs: DEFAULT_SAPLING_GROW_MS,
            });
            this.addFloatingText(targetPxX, targetPxY - 14, 'Tumbuh 18d...', '#6EE7B7');
          }

          // Placing a World-scope Lock or Area-scope Lock registers it immediately!
          if (def.isLock && isWorldScopeLock(def.id)) {
            const lkKey = lockTileKey(tx, ty);
            this.placedLocks.set(lkKey, {
              tileKey: lkKey,
              tx,
              ty,
              blockId: def.id,
              ownerId: this.actorId,
              ownerName: this.player.displayName,
              isPublic: false,
              ignoreEmptyAir: false,
              accessList: [],
              tiles: [],
            });
            this.world.isLocked = true;
            this.world.isPublic = false;
            this.world.ownerId = this.actorId;
            this.world.ownerName = this.player.displayName;
            this.spawnBurst(targetPxX, targetPxY, def.id === 55 ? '#60A5FA' : '#FDE047', 22, 190);
            this.addFloatingText(
              targetPxX,
              targetPxY - 18,
              `${def.code} LOCKED!`,
              def.id === 55 ? '#BAE6FD' : '#FDE047'
            );
            this.trauma = Math.min(1, this.trauma + 0.35);
            this.callbacks.onWorldLockedByBlock(this.world, def.name);
          } else if (def.isLock && isAreaScopeLock(def.id)) {
            const lkKey = lockTileKey(tx, ty);
            const budget = getLockTileBudget(def.id);
            const tiles = computeAreaLockTiles(
              this.world,
              tx,
              ty,
              budget,
              false,
              this.placedLocks.values()
            );
            this.placedLocks.set(lkKey, {
              tileKey: lkKey,
              tx,
              ty,
              blockId: def.id,
              ownerId: this.actorId,
              ownerName: this.player.displayName,
              isPublic: false,
              ignoreEmptyAir: false,
              accessList: [],
              tiles,
            });
            this.spawnBurst(targetPxX, targetPxY, def.baseColor, 14, 140);
            this.addFloatingText(
              targetPxX,
              targetPxY - 16,
              `${def.name} (${tiles.length} tile)`,
              '#7CE2F7'
            );
            this.callbacks.onSystemMessage(
              `${def.name} mengunci ${tiles.length}/${budget} tile. Pakai Wrench [E] untuk Edit Access & Public.`,
              'success'
            );
          }

          this.refreshStorageMetrics();
          this.callbacks.onWorldModified(this.world, 'place');
          this.pushHud(true);
          this.actionCooldown = 0.16;
          return;
        }

        if (def.layer === 'background' && bgId === AIR_ID) {
          if (!this.callbacks.onConsumeSelectedBlock(def.id)) {
            this.actionCooldown = 0.2;
            return;
          }
          this.world.bg[idx] = def.id;
          this.paintCachedTile(tx, ty);
          this.world.dirty = true;
          this.blocksPlaced += 1;
          this.player.punchTimer = 0.16;
          this.spawnBurst(targetPxX, targetPxY, def.baseColor, 5, 75);
          soundEngine.play('place');
          this.refreshStorageMetrics();
          this.callbacks.onWorldModified(this.world, 'place_bg');
          this.pushHud(true);
          this.actionCooldown = 0.15;
          return;
        }
      }
      // If tile is already occupied, seamlessly fall through to punching so play feels snappy!
    }

    // Punch foreground first, then background
    const targetLayer: 'fg' | 'bg' | null = fgId !== AIR_ID ? 'fg' : bgId !== AIR_ID ? 'bg' : null;
    if (!targetLayer) {
      this.player.punchTimer = 0.14;
      this.actionCooldown = 0.18;
      return;
    }

    const blockId = targetLayer === 'fg' ? fgId : bgId;
    const def = getBlock(blockId);
    if (!def) return;

    this.player.punchTimer = 0.18;
    this.actionCooldown = 0.16;

    const isSpecialBlock = blockId === 4 || blockId === 17;
    const canBreakSpecial = isSpecialBlock && hasMinRole(this.player.role, 'moderator');

    if (!Number.isFinite(def.hardness) && !canBreakSpecial) {
      soundEngine.play('error');
      this.spawnBurst(targetPxX, targetPxY, '#94A3B8', 4, 70);
      if (isInitialClick) {
        const msg = isSpecialBlock
          ? 'Hanya Dev & Mod yang bisa break Bedrock / Door Exit!'
          : 'Tidak bisa dihancurkan';
        this.addFloatingText(targetPxX, targetPxY - 14, msg, '#FCA5A5');
        if (isSpecialBlock) {
          this.callbacks.onSystemMessage(
            'Hanya Dev (Admin/Owner) dan Moderator yang dapat memecahkan Bedrock atau Main Door (Door Exit).',
            'warning'
          );
        }
      }
      return;
    }

    const requiredHits = Number.isFinite(def.hardness)
      ? def.hardness
      : hasMinRole(this.player.role, 'admin')
      ? 1
      : 3;
    const damageKey = idx * 2 + (targetLayer === 'fg' ? 0 : 1);
    const existing = this.damageMap.get(damageKey);
    const hits = (existing ? existing.hits : 0) + 1;

    if (hits >= requiredHits) {
      // Break block!
      this.damageMap.delete(damageKey);
      if (targetLayer === 'fg') {
        this.world.fg[idx] = AIR_ID;
      } else {
        this.world.bg[idx] = AIR_ID;
      }
      this.paintCachedTile(tx, ty);
      this.paintCachedTile(tx, ty + 1);
      this.world.dirty = true;
      this.blocksBroken += 1;

      const isLockBlock = def.isLock === true;
      const isHeavy = !Number.isFinite(def.hardness) || def.hardness >= 6 || def.rarity >= 25;
      if (isHeavy) {
        this.hitstopTimer = 0.038;
        this.trauma = Math.min(1, this.trauma + 0.36);
      } else {
        this.trauma = Math.min(1, this.trauma + 0.14);
      }

      soundEngine.play('break');
      this.spawnBurst(targetPxX, targetPxY, def.baseColor, isHeavy ? 18 : 10, isHeavy ? 190 : 130);
      this.spawnBurst(targetPxX, targetPxY, def.accentColor, 5, 110);

      // V2.01: CRITICAL EXPLOIT FIX — Lock blocks NEVER drop gems or advance gem combo!
      const nowMs = Date.now();
      const comboRes = isLockBlock
        ? { next: this.combo, multiplier: 1, bonusGems: 0 }
        : advanceComboStreak(this.combo, nowMs);
      if (!isLockBlock) {
        this.combo = comboRes.next;
      }

      let harvestBonusGems = 0;
      const tKey = makeTileKey(tx, ty);

      if (targetLayer === 'fg' && def.isSeed && def.seedOf) {
        // Harvest a real Growtopia two-color Seed Tree!
        const tree = this.plantedTrees.get(tKey);
        const yld = computeHarvestYield(tree, nowMs);
        this.plantedTrees.delete(tKey);
        harvestBonusGems = yld.bonusGems;
        const parentDef = getBlock(def.seedOf);

        if (yld.stage === 'mature' && yld.blocksDropped > 0 && parentDef) {
          this.spawnBurst(targetPxX, targetPxY - 6, parentDef.baseColor, 16, 150);
          this.spawnBurst(targetPxX, targetPxY - 6, '#FDE047', 10, 125);
          this.addFloatingText(
            targetPxX,
            targetPxY - 20,
            `PANEN ${parentDef.name} x${yld.blocksDropped}!`,
            '#A7F3D0'
          );
          // Floating parent block drop (NO gravity!)
          this.drops.push({
            id: this.nextDropId++,
            kind: 'block',
            blockId: parentDef.id,
            amount: yld.blocksDropped,
            x: targetPxX - 5,
            y: targetPxY - 2,
            vx: -38 - Math.random() * 24,
            vy: (Math.random() - 0.5) * 32,
            age: 0,
            pickupDelay: 0.38,
          });
          // Return paired seed(s)
          if (yld.seedsDropped > 0) {
            this.drops.push({
              id: this.nextDropId++,
              kind: 'block',
              blockId: def.id,
              amount: yld.seedsDropped,
              x: targetPxX + 6,
              y: targetPxY - 2,
              vx: 38 + Math.random() * 24,
              vy: (Math.random() - 0.5) * 32,
              age: 0,
              pickupDelay: 0.42,
            });
          }
        } else {
          // Harvested early (seed/sprout) -> return 1 seed, no blocks
          this.drops.push({
            id: this.nextDropId++,
            kind: 'block',
            blockId: def.id,
            amount: 1,
            x: targetPxX,
            y: targetPxY,
            vx: (Math.random() - 0.5) * 58,
            vy: (Math.random() - 0.5) * 40,
            age: 0,
            pickupDelay: 0.36,
          });
        }
      } else {
        // Normal block (or Gem Sapling #32)
        let extraBlockCount = 0;
        if (targetLayer === 'fg' && def.id === 32) {
          const yld = computeHarvestYield(this.plantedTrees.get(tKey), nowMs);
          this.plantedTrees.delete(tKey);
          harvestBonusGems = yld.bonusGems;
          extraBlockCount = yld.extraSaplings;
          if (yld.stage === 'mature') {
            this.spawnBurst(targetPxX, targetPxY - 6, '#6EE7B7', 16, 170);
            this.addFloatingText(targetPxX, targetPxY - 22, 'PANEN MATANG!', '#A7F3D0');
          }
        } else if (targetLayer === 'fg' && (def.id === 18 || def.id === 94)) {
          delete this.signs[tKey];
        } else if (targetLayer === 'fg' && def.isDoor) {
          this.doors.delete(tKey);
        }

        // Drop floating block pickup (NO downward gravity — settles neatly inside the broken tile!)
        this.drops.push({
          id: this.nextDropId++,
          kind: 'block',
          blockId: def.id,
          amount: 1 + extraBlockCount,
          x: targetPxX,
          y: targetPxY,
          vx: (Math.random() - 0.5) * 26,
          vy: (Math.random() - 0.5) * 18 - 6,
          age: 0,
          pickupDelay: 0.38,
        });

        // Growtopia seed drop chance scaled by block rarity (Magplant #146, Bedrock #4, Main Door #17, and locks NEVER drop seeds on break)
        const isZeroSeedDropOnBreak = isLockBlock || def.id === 146 || def.id === 4 || def.id === 17;
        if (!isZeroSeedDropOnBreak && canBlockHaveSeed(def)) {
          const seedChance =
            def.rarity <= 10 ? 0.46 : def.rarity <= 30 ? 0.28 : def.rarity <= 60 ? 0.12 : 0.03;
          if (Math.random() < seedChance) {
            const seedId = getSeedIdForBlock(def.id);
            if (seedId !== null && getBlock(seedId)) {
              this.drops.push({
                id: this.nextDropId++,
                kind: 'block',
                blockId: seedId,
                amount: 1,
                x: targetPxX + (Math.random() - 0.5) * 8,
                y: targetPxY + (Math.random() - 0.5) * 6,
                vx: (Math.random() - 0.5) * 30,
                vy: (Math.random() - 0.5) * 18 - 8,
                age: 0,
                pickupDelay: 0.44,
              });
            }
          }
        }
      }

      // Drop sparkling floating gems — STRICTLY 0 gems for ALL Lock blocks!
      if (!isLockBlock) {
        const [minG, maxG] = def.gemRange;
        const baseGem = maxG > 0 ? minG + Math.floor(Math.random() * (maxG - minG + 1)) : 0;
        const gemAmt = baseGem + harvestBonusGems + comboRes.bonusGems;
        const comboCount = comboRes.next.count;
        if (comboCount === 5 || comboCount === 10 || (comboCount > 10 && comboCount % 5 === 0)) {
          this.addFloatingText(
            targetPxX,
            targetPxY - 32,
            `COMBO ${comboCount}x (+${comboRes.bonusGems} Gem)`,
            '#FDE047'
          );
        }
        if (gemAmt > 0) {
          const gemColor = gemAmt >= 25 ? '#38BDF8' : gemAmt >= 10 ? '#F59E0B' : '#10B981';
          this.drops.push({
            id: this.nextDropId++,
            kind: 'gem',
            amount: gemAmt,
            x: targetPxX + (Math.random() - 0.5) * 8,
            y: targetPxY - 2,
            vx: (Math.random() - 0.5) * 28,
            vy: (Math.random() - 0.5) * 18 - 8,
            age: 0,
            pickupDelay: 0.34,
            gemColor,
          });
        }
      } else if (targetLayer === 'fg') {
        // Remove lock entry and unlock world if no world-scope lock remains
        this.placedLocks.delete(lockTileKey(tx, ty));
        if (isWorldScopeLock(def.id)) {
          let hasAnotherWorldLock = false;
          for (const lk of this.placedLocks.values()) {
            if (isWorldScopeLock(lk.blockId)) {
              hasAnotherWorldLock = true;
              break;
            }
          }
          if (!hasAnotherWorldLock) {
            this.world.isLocked = false;
            this.addFloatingText(targetPxX, targetPxY - 18, 'World terbuka', '#BAE6FD');
          }
        } else {
          this.addFloatingText(targetPxX, targetPxY - 16, `${def.name} dilepas`, '#BAE6FD');
        }
      }

      this.refreshStorageMetrics();
      this.callbacks.onWorldModified(this.world, 'break');
      this.pushHud(true);
    } else {
      this.damageMap.set(damageKey, {
        key: damageKey,
        layer: targetLayer,
        hits,
        lastHitAt: this.elapsedTime,
        flashTimer: 0.055,
      });
      soundEngine.play('punch');
      this.trauma = Math.min(1, this.trauma + 0.06);
      this.spawnBurst(targetPxX, targetPxY, def.detailColor, 4, 80);
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const angle = Math.random() * Math.PI * 2;
      const mag = (0.35 + Math.random() * 0.65) * speed;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 8;
      p.y = y + (Math.random() - 0.5) * 8;
      p.vx = Math.cos(angle) * mag;
      p.vy = Math.sin(angle) * mag - 45;
      p.size = 3 + Math.random() * 3.5;
      p.color = color;
      p.maxLife = 0.25 + Math.random() * 0.32;
      p.life = p.maxLife;
      p.gravity = 480;
    }
  }

  private addFloatingText(x: number, y: number, text: string, color: string): void {
    this.floatingTexts.push({
      x,
      y,
      vy: -36,
      text,
      color,
      life: 0.95,
      maxLife: 0.95,
    });
    if (this.floatingTexts.length > 20) {
      this.floatingTexts.shift();
    }
  }

  private snapCameraToPlayer(): void {
    this.camX = this.player.x + this.player.w * 0.5;
    this.camY = this.player.y + this.player.h * 0.5 - 24;
    this.clampCamera();
  }

  private clampCamera(): void {
    const halfW = this.viewW * 0.5 / this.zoom;
    const halfH = this.viewH * 0.5 / this.zoom;
    const worldPxW = this.world.width * TILE_SIZE;
    const worldPxH = this.world.height * TILE_SIZE;

    if (worldPxW <= halfW * 2) {
      this.camX = worldPxW * 0.5;
    } else {
      this.camX = Math.max(halfW, Math.min(worldPxW - halfW, this.camX));
    }

    if (worldPxH <= halfH * 2) {
      this.camY = worldPxH * 0.5;
    } else {
      this.camY = Math.max(halfH - 96, Math.min(worldPxH - halfH, this.camY));
    }
  }

  private startLoop(): void {
    this.lastFrameTime = performance.now();
    const tick = (now: number) => {
      if (this.destroyed) return;
      const frameStart = performance.now();
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      this.update(dt);
      this.render();

      const elapsed = performance.now() - frameStart;
      // Run at full native 60Hz+ rAF on desktop and mobile phones (zero artificial jump/input delay!).
      // Only yield briefly if a severely stalled software renderer exceeds 45ms on a single frame.
      if (elapsed > 45) {
        this.paceTimerId = window.setTimeout(() => {
          if (!this.destroyed) {
            this.rafId = requestAnimationFrame(tick);
          }
        }, Math.min(32, Math.round(elapsed * 0.5)));
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(dt: number): void {
    this.elapsedTime += dt;

    // Drift clouds gently in both title and playing states
    if (this.phase !== 'paused') {
      for (const c of this.clouds) {
        c.x += c.speed * dt;
        if (c.x > this.viewW + 260) {
          c.x = -c.w - 60;
        }
      }
    }

    // Decay screen shake & hit flashes in real dt
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    for (const [k, dmg] of this.damageMap.entries()) {
      dmg.flashTimer = Math.max(0, dmg.flashTimer - dt);
      if (this.elapsedTime - dmg.lastHitAt > 4.5) {
        this.damageMap.delete(k);
      }
    }

    if (this.phase === 'title') {
      // Smooth Live World Camera Tour with ample upper sky negative space for title lockup
      this.titleTime += dt;
      const centerPx = this.world.spawnX * TILE_SIZE;
      this.camX = centerPx + Math.sin(this.titleTime * 0.16) * 210;
      // Offset camera upward so ground sits neatly in lower third and bright sky crowns upper 48%
      this.camY = (this.world.spawnY - 4.7) * TILE_SIZE;
      this.clampCamera();
      this.updateParticles(dt);
      return;
    }

    if (this.phase === 'paused') {
      return;
    }

    // Sim-level hitstop freeze on heavy breaks (note: jumpQueued stays latched across hitstop!)
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateParticles(dt * 0.25);
      return;
    }

    // Decay active emote & floating speech bubble timers
    if (this.activeEmoteTimer > 0) {
      this.activeEmoteTimer = Math.max(0, this.activeEmoteTimer - dt);
      this.emoteParticleAccum += dt;
      if (
        this.activeEmote &&
        this.emoteParticleAccum >= 0.42 &&
        ['love', 'kiss', 'cry', 'furious', 'dance', 'cheer', 'sleep'].includes(this.activeEmote)
      ) {
        this.emoteParticleAccum = 0;
        const emDef = getEmoteById(this.activeEmote);
        const px = this.player.x + this.player.w * 0.5 + (Math.random() - 0.5) * 14;
        const py = this.player.y + (this.activeEmote === 'cry' ? 8 : -2);
        this.spawnBurst(px, py, emDef?.particleColor ?? '#FDE047', 1, 28);
      }
      if (this.activeEmoteTimer <= 0) {
        this.activeEmote = null;
      }
    }
    if (this.speechBubbleTimer > 0) {
      this.speechBubbleTimer = Math.max(0, this.speechBubbleTimer - dt);
      if (this.speechBubbleTimer <= 0) {
        this.speechBubbleText = '';
      }
    }

    this.doorEnterCooldown = Math.max(0, this.doorEnterCooldown - dt);

    // Quick door entry when standing still on a linked door and pressing W/ArrowUp (never hijacks touch-jump!)
    const upOnlyPressed =
      !this.inputBlockedByUi &&
      !this.touchState.jump &&
      (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) &&
      !this.keysHeld.has('Space') &&
      !this.jumpWasHeld &&
      this.player.grounded &&
      Math.abs(this.player.vx) < 28;
    if (upOnlyPressed && this.doorEnterCooldown <= 0) {
      const near = this.getNearbyDoor();
      if (near && near.destination) {
        this.tryEnterNearbyDoor();
        this.jumpWasHeld = true;
        this.jumpQueued = false;
        return;
      }
    }

    // Gather movement input (consumes latched jumpQueued so ultra-fast taps fire on frame 0!)
    const jumpHeld =
      !this.inputBlockedByUi &&
      (this.keysHeld.has('Space') ||
        this.keysHeld.has('KeyW') ||
        this.keysHeld.has('ArrowUp') ||
        this.touchState.jump);
    const jumpJustPressed = !this.inputBlockedByUi && (this.jumpQueued || (jumpHeld && !this.jumpWasHeld));
    const jumpJustReleased = !jumpHeld && this.jumpWasHeld && !this.jumpQueued;
    this.jumpQueued = false;

    const isFlying = this.modFlags.fly || this.modFlags.ghost;
    const input: MovementInput = {
      left: !this.inputBlockedByUi && (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft') || this.touchState.left),
      right: !this.inputBlockedByUi && (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight') || this.touchState.right),
      down:
        !this.inputBlockedByUi &&
        (this.keysHeld.has('KeyS') ||
          this.keysHeld.has('ArrowDown') ||
          (isFlying && (this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight'))) ||
          this.touchState.down),
      jumpHeld,
      jumpJustPressed,
      jumpJustReleased,
      fly: this.modFlags.fly,
      ghost: this.modFlags.ghost,
      frozen: this.modFlags.frozen,
      speedMult: this.modFlags.speedMult,
      isTileBlocked: (tx, ty) => this.isLockedDoorTile(tx, ty),
    };
    this.jumpWasHeld = jumpHeld;

    const phys = stepPlayerPhysics(this.player, this.world, input, dt);
    if (phys.jumped) {
      soundEngine.play('jump');
      this.spawnBurst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h, '#E2E8F0', 4, 65);
    }
    if (phys.landed) {
      soundEngine.play('land');
      this.spawnBurst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h, '#CBD5E1', 5, 70);
    }
    if (phys.waterSplash) {
      soundEngine.play('land');
      this.spawnBurst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h - 4, '#BAE6FD', 8, 95);
      this.spawnBurst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h - 2, '#38BDF8', 5, 75);
    }
    if (phys.bounced) {
      soundEngine.play('bounce');
      this.trauma = Math.min(1, this.trauma + 0.18);
      this.spawnBurst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h, '#FDE047', 10, 140);
    }
    if (phys.lavaHit) {
      soundEngine.play('hurt');
      this.trauma = Math.min(1, this.trauma + 0.35);
      this.spawnBurst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h * 0.6, '#F97316', 12, 160);
      this.addFloatingText(this.player.x + 11, this.player.y - 8, 'Panas!', '#FCA5A5');
    }

    // Hold-to-punch / place cooldown
    this.actionCooldown = Math.max(0, this.actionCooldown - dt);
    if (this.pointerDown && !this.inputBlockedByUi) {
      this.tryPointerAction(false);
    } else if (this.touchState.action && !this.inputBlockedByUi && this.actionCooldown <= 0) {
      this.triggerPunchAhead();
    }

    // Smooth camera follow
    const targetCamX = this.player.x + this.player.w * 0.5 + this.player.facing * 20;
    const targetCamY = this.player.y + this.player.h * 0.5 - 24;
    const follow = 1 - Math.exp(-8.5 * dt);
    this.camX += (targetCamX - this.camX) * follow;
    this.camY += (targetCamY - this.camY) * follow;
    this.clampCamera();

    this.updateDoorAnimations(dt);
    this.updateDrops(dt);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);

    // Push discrete integer coordinate, water state, or nearby door changes to React HUD at most ~8Hz
    const tx = Math.floor((this.player.x + this.player.w * 0.5) / TILE_SIZE);
    const ty = Math.floor((this.player.y + this.player.h * 0.5) / TILE_SIZE);
    const doorNear = this.getNearbyDoor();
    const doorKey = doorNear ? `${doorNear.tx},${doorNear.ty}:${doorNear.destination}` : '';
    if (
      (tx !== this.lastTileX ||
        ty !== this.lastTileY ||
        doorKey !== this.lastNearbyDoorKey ||
        this.player.inWater !== this.lastInWater) &&
      this.elapsedTime - this.lastHudPushAt > 0.1
    ) {
      this.pushHud(false);
    }
  }

  private canActorPassDoor(tx: number, ty: number): boolean {
    if (this.modFlags.ghost || canModerate(this.player.role)) return true;
    const cfg = this.doors.get(lockTileKey(tx, ty));
    if (!cfg || cfg.isPublic) return true;
    return canActorEditTile(
      this.world,
      tx,
      ty,
      this.actorId,
      this.player.displayName,
      this.player.role,
      this.placedLocks,
      false
    ).allowed;
  }

  private isLockedDoorTile(tx: number, ty: number): boolean {
    if (tx < 0 || tx >= this.world.width || ty < 0 || ty >= this.world.height) return false;
    const fgId = this.world.fg[ty * this.world.width + tx];
    if (fgId === AIR_ID || fgId === 17) return false;
    if (!getBlock(fgId)?.isDoor) return false;
    return !this.canActorPassDoor(tx, ty);
  }

  private updateDoorAnimations(dt: number): void {
    const pCx = this.player.x + this.player.w * 0.5;
    const pCy = this.player.y + this.player.h * 0.5;
    const pTx = Math.floor(pCx / TILE_SIZE);
    const pTy = Math.floor(pCy / TILE_SIZE);
    const wantedOpen = new Set<string>();

    if (this.phase === 'playing' && !this.modFlags.invis) {
      for (let ty = Math.max(0, pTy - 2); ty <= Math.min(this.world.height - 1, pTy + 2); ty++) {
        const row = ty * this.world.width;
        for (let tx = Math.max(0, pTx - 2); tx <= Math.min(this.world.width - 1, pTx + 2); tx++) {
          const fgId = this.world.fg[row + tx];
          if (fgId === AIR_ID || !getBlock(fgId)?.isDoor) continue;
          const dCx = (tx + 0.5) * TILE_SIZE;
          const dCy = (ty + 0.5) * TILE_SIZE;
          if (
            Math.abs(pCx - dCx) <= TILE_SIZE * 1.18 &&
            Math.abs(pCy - dCy) <= TILE_SIZE * 0.94 &&
            this.canActorPassDoor(tx, ty)
          ) {
            const key = lockTileKey(tx, ty);
            wantedOpen.add(key);
            if (!this.doorOpenMap.has(key)) {
              this.doorOpenMap.set(key, 0);
            }
          }
        }
      }
    }

    for (const [key, prev] of this.doorOpenMap.entries()) {
      const target = wantedOpen.has(key) ? 1 : 0;
      const speed = target > prev ? 8.5 : 5.2;
      const next = prev + Math.sign(target - prev) * Math.min(Math.abs(target - prev), speed * dt);
      if (next <= 0.005 && target === 0) {
        this.doorOpenMap.delete(key);
      } else {
        this.doorOpenMap.set(key, next);
      }
    }
  }

  private updateDrops(dt: number): void {
    // Ghost moderators phase past items without collecting anything
    const canCollect = !this.modFlags.ghost;
    // Growtopia-authentic FLOATING drops (ZERO downward gravity, ZERO long-range magnet!)
    const damp = Math.exp(-8.5 * dt);
    const maxX = (this.world.width - 0.4) * TILE_SIZE;
    const maxY = (this.world.height - 0.8) * TILE_SIZE;

    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= damp;
      d.vy *= damp;

      // Keep gently inside world bounds
      if (d.x < TILE_SIZE * 0.4) d.x = TILE_SIZE * 0.4;
      else if (d.x > maxX) d.x = maxX;
      if (d.y < TILE_SIZE * 0.4) d.y = TILE_SIZE * 0.4;
      else if (d.y > maxY) d.y = maxY;

      const readyAge = d.pickupDelay ?? 0.36;
      // Direct character hitbox contact required — never auto-vacuums items before touching!
      if (canCollect && d.age > readyAge && doesPlayerTouchDrop(this.player, d.x, d.y, d.kind)) {
        if (d.kind === 'gem') {
          this.callbacks.onGainGems(d.amount);
          soundEngine.play('gem');
          this.addFloatingText(d.x, d.y - 10, `+${d.amount} Gems`, d.gemColor || '#34D399');
        } else if (d.blockId) {
          this.callbacks.onGainBlock(d.blockId, d.amount);
        }
        this.drops.splice(i, 1);
      } else if (d.age > 90) {
        this.drops.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  private pushHud(force: boolean): void {
    const tx = Math.floor((this.player.x + this.player.w * 0.5) / TILE_SIZE);
    const ty = Math.floor((this.player.y + this.player.h * 0.5) / TILE_SIZE);
    const nearbyDoor = this.getNearbyDoor();
    const doorKey = nearbyDoor ? `${nearbyDoor.tx},${nearbyDoor.ty}:${nearbyDoor.destination}` : '';
    if (
      !force &&
      tx === this.lastTileX &&
      ty === this.lastTileY &&
      doorKey === this.lastNearbyDoorKey &&
      this.player.inWater === this.lastInWater
    ) {
      return;
    }
    this.lastTileX = tx;
    this.lastTileY = ty;
    this.lastNearbyDoorKey = doorKey;
    this.lastInWater = this.player.inWater;
    this.lastHudPushAt = this.elapsedTime;
    this.callbacks.onHudUpdate({
      worldName: this.world.name,
      worldTheme: this.world.theme,
      ownerName: this.world.ownerName,
      isLocked: this.world.isLocked,
      tileX: tx,
      tileY: ty,
      rleRuns: this.cachedStorage.rleRuns,
      rleBytes: this.cachedStorage.rleBytes,
      rawBytes: this.cachedStorage.rawBytes,
      blocksBroken: this.blocksBroken,
      blocksPlaced: this.blocksPlaced,
      nearbyDoor,
      activeLockCount: this.placedLocks.size,
      activeEmote: this.activeEmote,
      modFlags: { ...this.modFlags },
      inWater: this.player.inWater,
    });
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    const pal = THEME_PALETTES[this.world.theme] || THEME_PALETTES.daylight;

    // 1. Layered Sky Backdrop (cached per height & theme)
    const skyKey = `${this.world.theme}:${this.viewH}`;
    if (!this.cachedSkyGrad || this.cachedSkyKey !== skyKey) {
      const skyGrad = ctx.createLinearGradient(0, 0, 0, this.viewH);
      skyGrad.addColorStop(0, pal.skyTop);
      skyGrad.addColorStop(0.55, pal.skyMid);
      skyGrad.addColorStop(1, pal.skyBottom);
      this.cachedSkyGrad = skyGrad;
      this.cachedSkyKey = skyKey;
    }
    ctx.fillStyle = this.cachedSkyGrad;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // Optional stars for night / sunset / crystal themes
    if (pal.stars) {
      for (const s of this.stars) {
        const alpha = 0.35 + 0.55 * Math.abs(Math.sin(this.elapsedTime * 1.4 + s.phase));
        ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
        ctx.fillRect(Math.floor(s.nx * this.viewW), Math.floor(s.ny * this.viewH), s.size, s.size);
      }
    }

    // Sun / Moon disc in calm right-upper corner
    const sunX = this.viewW * 0.84 - (this.camX * 0.03);
    const sunY = this.viewH * 0.2;
    ctx.fillStyle = pal.sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 64, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.sunColor;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 30, 0, Math.PI * 2);
    ctx.fill();

    // Stylized chunky clouds
    for (const c of this.clouds) {
      const cx = Math.floor(c.x - this.camX * 0.08) % (this.viewW + 320);
      const drawX = cx < -c.w ? cx + this.viewW + 320 : cx;
      const cy = Math.floor(c.y);
      ctx.fillStyle = pal.cloudShade;
      ctx.fillRect(drawX, cy + 12, c.w, 18);
      ctx.fillStyle = pal.cloudColor;
      ctx.fillRect(drawX + 6, cy + 4, c.w - 12, 20);
      ctx.fillRect(drawX + Math.floor(c.w * 0.22), cy - 8, Math.floor(c.w * 0.48), 16);
    }

    // Parallax rolling horizon hills
    this.drawParallaxHills(ctx, pal.hillFar, 0.14, this.viewH * 0.64, 38, 0.0045);
    this.drawParallaxHills(ctx, pal.hillNear, 0.24, this.viewH * 0.72, 28, 0.0068);

    // 2. World Space Transform (with trauma^2 camera shake)
    const shakeMag = this.trauma * this.trauma * 9;
    const shakeX = shakeMag > 0.05 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
    const shakeY = shakeMag > 0.05 ? (Math.random() - 0.5) * 2 * shakeMag : 0;

    ctx.save();
    ctx.translate(
      Math.round(this.viewW * 0.5 + shakeX),
      Math.round(this.viewH * 0.5 + shakeY)
    );
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-Math.round(this.camX), -Math.round(this.camY));
    ctx.imageSmoothingEnabled = false;

    const halfW = this.viewW * 0.5 / this.zoom + TILE_SIZE * 2;
    const halfH = this.viewH * 0.5 / this.zoom + TILE_SIZE * 2;
    const minTx = Math.max(0, Math.floor((this.camX - halfW) / TILE_SIZE));
    const maxTx = Math.min(this.world.width - 1, Math.ceil((this.camX + halfW) / TILE_SIZE));
    const minTy = Math.max(0, Math.floor((this.camY - halfH) / TILE_SIZE));
    const maxTy = Math.min(this.world.height - 1, Math.ceil((this.camY + halfH) / TILE_SIZE));

    // Single-blit cached foreground + background world canvas (98% fewer draw calls!)
    if (this.worldCacheDirty) {
      this.rebuildWorldCache();
    }
    if (this.worldCacheCanvas) {
      const sx = minTx * 16;
      const sy = minTy * 16;
      const sw = (maxTx - minTx + 1) * 16;
      const sh = (maxTy - minTy + 1) * 16;
      ctx.drawImage(
        this.worldCacheCanvas,
        sx,
        sy,
        sw,
        sh,
        minTx * TILE_SIZE,
        minTy * TILE_SIZE,
        (maxTx - minTx + 1) * TILE_SIZE,
        (maxTy - minTy + 1) * TILE_SIZE
      );
    }

    // Live animated Doors/Entrances (open on pass-through!) & animated Lava / Water / Acid liquids
    this.drawAnimatedDoorsAndLiquids(ctx, minTx, maxTx, minTy, maxTy);

    // Dynamic soft circular halos on visible emissive blocks (including V2 blocks 50..57)
    for (let ty = minTy; ty <= maxTy; ty++) {
      const rowOffset = ty * this.world.width;
      const cy = (ty + 0.5) * TILE_SIZE;
      for (let tx = minTx; tx <= maxTx; tx++) {
        const fgId = this.world.fg[rowOffset + tx];
        if (
          fgId !== 23 &&
          fgId !== 24 &&
          fgId !== 17 &&
          fgId !== 34 &&
          fgId !== 33 &&
          fgId !== 35 &&
          fgId !== 50 &&
          fgId !== 51 &&
          fgId !== 53 &&
          fgId !== 54 &&
          fgId !== 55 &&
          fgId !== 56 &&
          fgId !== 57
        ) {
          continue;
        }
        const cx = (tx + 0.5) * TILE_SIZE;
        const speed = fgId === 53 ? 7.5 : 3.0;
        const pulse = 0.11 + 0.05 * Math.sin(this.elapsedTime * speed + tx * 0.9 + ty);
        ctx.fillStyle =
          fgId === 23 || fgId === 51 || fgId === 54
            ? `rgba(254, 240, 138, ${pulse.toFixed(2)})`
            : fgId === 24 || fgId === 17 || fgId === 56
            ? `rgba(125, 211, 252, ${pulse.toFixed(2)})`
            : fgId === 55 || fgId === 50
            ? `rgba(96, 165, 250, ${(pulse + 0.03).toFixed(2)})`
            : fgId === 57
            ? `rgba(94, 234, 212, ${(pulse + 0.04).toFixed(2)})`
            : fgId === 34 || fgId === 53
            ? `rgba(251, 146, 60, ${pulse.toFixed(2)})`
            : fgId === 33
            ? `rgba(253, 224, 71, ${pulse.toFixed(2)})`
            : `rgba(110, 231, 183, ${pulse.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(cx, cy, fgId === 51 || fgId === 55 ? TILE_SIZE * 0.85 : TILE_SIZE * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Active tile damage cracks & white hit flashes (foreground + background)
    for (const dmg of this.damageMap.values()) {
      const idx = Math.floor(dmg.key / 2);
      const tx = idx % this.world.width;
      const ty = Math.floor(idx / this.world.width);
      const id = dmg.layer === 'fg' ? this.world.fg[idx] : this.world.bg[idx];
      const def = getBlock(id);
      if (def) {
        const reqHits = Number.isFinite(def.hardness) ? def.hardness : 3;
        this.drawCracks(
          ctx,
          tx * TILE_SIZE,
          ty * TILE_SIZE,
          dmg.hits / reqHits,
          dmg.flashTimer > 0
        );
      }
    }

    // Translucent Growtopia Area Lock border overlays when holding Wrench, holding a Lock, or hovering a Lock
    const holdingLock =
      this.toolMode === 'block' && this.selectedBlockId !== null && getBlock(this.selectedBlockId)?.isLock === true;
    const hoveringLock =
      this.hoverTileX >= 0 &&
      this.hoverTileY >= 0 &&
      this.placedLocks.has(lockTileKey(this.hoverTileX, this.hoverTileY));
    if (this.phase === 'playing' && (this.toolMode === 'wrench' || holdingLock || hoveringLock)) {
      this.drawAreaLockOverlays(ctx);
    }

    // Growtopia Two-Color Trees, Door Labels & Signboard overlays
    this.drawWorldPropsOverlays(ctx);

    // Floating collectible drops (gems, blocks & seeds — hovering in mid-air like Growtopia!)
    for (const d of this.drops) {
      const bob = Math.sin(this.elapsedTime * 4.2 + d.id * 1.3) * 2.4;
      if (d.kind === 'gem') {
        const gx = Math.round(d.x);
        const gy = Math.round(d.y + bob);
        ctx.fillStyle = '#0A1A24';
        ctx.beginPath();
        ctx.moveTo(gx, gy - 7);
        ctx.lineTo(gx + 6, gy);
        ctx.lineTo(gx, gy + 7);
        ctx.lineTo(gx - 6, gy);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = d.gemColor || '#10B981';
        ctx.beginPath();
        ctx.moveTo(gx, gy - 5);
        ctx.lineTo(gx + 4.5, gy);
        ctx.lineTo(gx, gy + 5);
        ctx.lineTo(gx - 4.5, gy);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(gx - 2, gy - 3, 2, 2);
      } else if (d.blockId) {
        const sprite = getBlockSprite(d.blockId);
        if (sprite) {
          const sx = Math.round(d.x - 9);
          const sy = Math.round(d.y - 9 + bob);
          // Classic Growtopia translucent floating item box
          ctx.fillStyle = 'rgba(10, 28, 40, 0.72)';
          ctx.fillRect(sx - 1, sy - 1, 20, 20);
          ctx.strokeStyle = isSeedId(d.blockId) ? 'rgba(134, 239, 172, 0.92)' : 'rgba(255, 255, 255, 0.85)';
          ctx.lineWidth = 1;
          ctx.strokeRect(sx - 0.5, sy - 0.5, 19, 19);
          ctx.drawImage(sprite, sx + 1, sy + 1, 16, 16);
          if (d.amount > 1) {
            ctx.font = '700 7.5px "JetBrains Mono", monospace';
            ctx.textAlign = 'right';
            ctx.fillStyle = '#08141C';
            ctx.fillText(String(d.amount), sx + 18, sy + 18);
            ctx.fillStyle = '#FEF08A';
            ctx.fillText(String(d.amount), sx + 17.5, sy + 17.5);
          }
        }
      }
    }

    // Hover targeting reticle in playing state
    if (
      this.phase === 'playing' &&
      !this.inputBlockedByUi &&
      this.hoverTileX >= 0 &&
      this.hoverTileX < this.world.width &&
      this.hoverTileY >= 0 &&
      this.hoverTileY < this.world.height
    ) {
      const inReach = isWithinReach(this.player, this.hoverTileX, this.hoverTileY, 4.8);
      const permCheck =
        this.toolMode === 'wrench'
          ? { allowed: true }
          : canActorEditTile(
              this.world,
              this.hoverTileX,
              this.hoverTileY,
              this.actorId,
              this.player.displayName,
              this.player.role,
              this.placedLocks,
              false
            );
      const editable = permCheck.allowed;
      const rx = this.hoverTileX * TILE_SIZE;
      const ry = this.hoverTileY * TILE_SIZE;

      // Ghost preview when placing block / splicing seed
      if (this.toolMode === 'block' && this.selectedBlockId && inReach && editable) {
        const def = getBlock(this.selectedBlockId);
        const idx = this.hoverTileY * this.world.width + this.hoverTileX;
        const canPlace =
          def &&
          ((def.layer === 'foreground' && this.world.fg[idx] === AIR_ID) ||
            (def.layer === 'background' && this.world.bg[idx] === AIR_ID));
        const canSplice =
          def?.isSeed &&
          def.seedOf &&
          isSeedId(this.world.fg[idx]) &&
          Boolean(trySpliceTree(getBlockIdForSeed(this.world.fg[idx]) || 0, def.seedOf));
        if (canPlace || canSplice) {
          const sp = getBlockSprite(def.id);
          if (sp) {
            ctx.save();
            ctx.globalAlpha = canSplice ? 0.65 : 0.45;
            ctx.drawImage(sp, rx, ry, TILE_SIZE, TILE_SIZE);
            ctx.restore();
          }
        }
        if (canSplice) {
          ctx.strokeStyle = '#FDE047';
          ctx.lineWidth = 2;
          ctx.strokeRect(rx + 1, ry + 1, TILE_SIZE - 2, TILE_SIZE - 2);
        }
      }

      ctx.strokeStyle = inReach && editable ? 'rgba(255, 255, 255, 0.92)' : 'rgba(248, 113, 113, 0.72)';
      ctx.lineWidth = 2;
      ctx.strokeRect(rx + 1, ry + 1, TILE_SIZE - 2, TILE_SIZE - 2);
    }

    // Player Avatar
    this.drawPlayer(ctx);

    // Translucent water sheen & foam line drawn over the player's submerged body
    this.drawWaterForegroundSheen(ctx, minTx, maxTx, minTy, maxTy);

    // Pooled Particles
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x - p.size * 0.5), Math.round(p.y - p.size * 0.5), Math.round(p.size), Math.round(p.size));
    }
    ctx.globalAlpha = 1;

    // Floating texts (+Gems, World Locked, etc.)
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (const ft of this.floatingTexts) {
      ctx.globalAlpha = Math.min(1, ft.life / (ft.maxLife * 0.45));
      ctx.strokeStyle = '#08141C';
      ctx.lineWidth = 3;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // V2 Feather-light screen-space atmospheric motes (sunlight dust / fireflies / snow)
    const moteColor =
      this.world.theme === 'crystal'
        ? 'rgba(240, 249, 255, 0.55)'
        : this.world.theme === 'night'
        ? 'rgba(167, 243, 208, 0.52)'
        : this.world.theme === 'sunset'
        ? 'rgba(254, 215, 170, 0.44)'
        : 'rgba(255, 251, 235, 0.36)';
    ctx.fillStyle = moteColor;
    for (const m of this.motes) {
      const mx =
        ((m.nx + this.elapsedTime * m.speed * (this.world.theme === 'crystal' ? 0.45 : 0.7) + Math.sin(this.elapsedTime + m.phase) * 0.015) % 1 + 1) % 1;
      const my =
        this.world.theme === 'crystal'
          ? (m.ny + this.elapsedTime * (m.speed * 1.4)) % 1
          : ((m.ny - this.elapsedTime * (m.speed * 0.35) + Math.cos(this.elapsedTime * 1.2 + m.phase) * 0.018) % 1 + 1) % 1;
      ctx.fillRect(Math.floor(mx * this.viewW), Math.floor(my * this.viewH), m.size, m.size);
    }

    ctx.restore();
  }

  private drawParallaxHills(
    ctx: CanvasRenderingContext2D,
    color: string,
    factor: number,
    baseY: number,
    amp: number,
    freq: number
  ): void {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, this.viewH);
    const offset = this.camX * factor;
    const step = 24;
    for (let sx = 0; sx <= this.viewW + step; sx += step) {
      const wx = sx + offset;
      const y = baseY + Math.sin(wx * freq) * amp + Math.cos(wx * freq * 0.47) * (amp * 0.55);
      ctx.lineTo(sx, Math.round(y));
    }
    ctx.lineTo(this.viewW, this.viewH);
    ctx.closePath();
    ctx.fill();
  }

  private drawCracks(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    ratio: number,
    flash: boolean
  ): void {
    if (flash) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
    }
    ctx.strokeStyle = 'rgba(10, 14, 18, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 6);
    ctx.lineTo(px + 15, py + 15);
    if (ratio >= 0.35) {
      ctx.lineTo(px + 24, py + 11);
      ctx.moveTo(px + 15, py + 15);
      ctx.lineTo(px + 11, py + 25);
    }
    if (ratio >= 0.65) {
      ctx.moveTo(px + 15, py + 15);
      ctx.lineTo(px + 25, py + 24);
      ctx.moveTo(px + 5, py + 18);
      ctx.lineTo(px + 12, py + 14);
    }
    ctx.stroke();
  }

  private drawAreaLockOverlays(ctx: CanvasRenderingContext2D): void {
    for (const lk of this.placedLocks.values()) {
      if (!isAreaScopeLock(lk.blockId) || lk.tiles.length === 0) continue;
      const { fill, stroke } = getLockBorderColor(lk.blockId);
      const tileSet = new Set(lk.tiles);
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.6;
      for (const tk of lk.tiles) {
        const [xStr, yStr] = tk.split(',');
        const tx = Number(xStr);
        const ty = Number(yStr);
        const px = tx * TILE_SIZE;
        const py = ty * TILE_SIZE;
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        // Draw crisp outer perimeter borders only where neighbor isn't in same lock
        ctx.beginPath();
        if (!tileSet.has(lockTileKey(tx, ty - 1))) {
          ctx.moveTo(px, py + 0.5);
          ctx.lineTo(px + TILE_SIZE, py + 0.5);
        }
        if (!tileSet.has(lockTileKey(tx, ty + 1))) {
          ctx.moveTo(px, py + TILE_SIZE - 0.5);
          ctx.lineTo(px + TILE_SIZE, py + TILE_SIZE - 0.5);
        }
        if (!tileSet.has(lockTileKey(tx - 1, ty))) {
          ctx.moveTo(px + 0.5, py);
          ctx.lineTo(px + 0.5, py + TILE_SIZE);
        }
        if (!tileSet.has(lockTileKey(tx + 1, ty))) {
          ctx.moveTo(px + TILE_SIZE - 0.5, py);
          ctx.lineTo(px + TILE_SIZE - 0.5, py + TILE_SIZE);
        }
        ctx.stroke();
      }
    }
  }

  private drawGrowtopiaTree(
    ctx: CanvasRenderingContext2D,
    tree: PlantedTree,
    nowMs: number,
    playerCx: number,
    playerCy: number
  ): void {
    const parent = getBlock(tree.blockId);
    const primary = parent?.baseColor ?? '#22C55E';
    const secondary = parent?.accentColor ?? '#15803D';
    const fruitColor = parent?.detailColor ?? '#FDE047';
    const txPx = tree.tx * TILE_SIZE;
    const tyPx = tree.ty * TILE_SIZE;
    const cx = txPx + TILE_SIZE * 0.5;
    const bottomY = tyPx + TILE_SIZE;
    const prog = getTreeProgress(tree, nowMs);
    const stage = getTreeStage(tree, nowMs);
    const sway = Math.sin(this.elapsedTime * 2.1 + tree.tx * 0.9) * (stage === 'mature' ? 0.9 : 0.4);

    if (stage === 'seed') {
      // Soil mound + cute planted two-tone Growtopia seed + tiny green shoot
      ctx.fillStyle = '#4A2E1A';
      ctx.fillRect(txPx + 7, bottomY - 4, 18, 4);
      ctx.fillStyle = '#6B4226';
      ctx.fillRect(txPx + 9, bottomY - 6, 14, 3);
      ctx.fillStyle = '#0A1620';
      ctx.fillRect(cx - 5, bottomY - 12, 10, 8);
      ctx.fillStyle = primary;
      ctx.fillRect(cx - 4, bottomY - 11, 8, 6);
      ctx.fillStyle = secondary;
      ctx.fillRect(cx - 4, bottomY - 8, 8, 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cx - 3, bottomY - 10, 2, 2);
      // Tiny green sprout
      ctx.fillStyle = '#22C55E';
      ctx.fillRect(cx - 1, bottomY - 15, 2, 4);
      ctx.fillRect(cx + 1, bottomY - 16, 3, 2);
    } else if (stage === 'sprout') {
      // Young Growtopia sapling stem + small two-color leaf bush
      ctx.fillStyle = '#3B2314';
      ctx.fillRect(cx - 3, bottomY - 14, 6, 14);
      ctx.fillStyle = '#6B4226';
      ctx.fillRect(cx - 2, bottomY - 13, 4, 13);
      // Leafy two-tone bush
      ctx.fillStyle = '#0A1620';
      ctx.fillRect(Math.round(cx - 10 + sway), bottomY - 26, 20, 14);
      ctx.fillStyle = secondary;
      ctx.fillRect(Math.round(cx - 9 + sway), bottomY - 25, 18, 12);
      ctx.fillStyle = primary;
      ctx.fillRect(Math.round(cx - 8 + sway), bottomY - 24, 15, 8);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(Math.round(cx - 6 + sway), bottomY - 23, 5, 3);
    } else {
      // MATURE Iconic Growtopia Two-Color Blocky Tree with glowing ripe fruits!
      // Dark bark outline + roots
      ctx.fillStyle = '#0A1620';
      ctx.fillRect(cx - 5, bottomY - 18, 10, 18);
      ctx.fillRect(cx - 8, bottomY - 4, 16, 4);
      ctx.fillStyle = '#5C3A21';
      ctx.fillRect(cx - 4, bottomY - 17, 8, 17);
      ctx.fillStyle = '#7A4F2E';
      ctx.fillRect(cx - 3, bottomY - 17, 3, 16);
      ctx.fillStyle = '#3F2716';
      ctx.fillRect(cx + 1, bottomY - 16, 2, 14);

      // Lush blocky layered crown (extends slightly above tile just like Growtopia!)
      const ox = Math.round(sway);
      ctx.fillStyle = '#0A1620';
      ctx.fillRect(txPx - 2 + ox, tyPx - 8, TILE_SIZE + 4, 24);
      ctx.fillRect(txPx + 2 + ox, tyPx - 12, TILE_SIZE - 4, 6);

      // Base foliage tinted with parent block secondary/primary colors
      ctx.fillStyle = secondary;
      ctx.fillRect(txPx - 1 + ox, tyPx - 7, TILE_SIZE + 2, 22);
      ctx.fillRect(txPx + 3 + ox, tyPx - 11, TILE_SIZE - 6, 5);

      ctx.fillStyle = primary;
      ctx.fillRect(txPx + 1 + ox, tyPx - 6, TILE_SIZE - 4, 16);
      ctx.fillRect(txPx + 5 + ox, tyPx - 10, TILE_SIZE - 10, 5);

      // Leaf pixel highlights
      ctx.fillStyle = 'rgba(255,255,255,0.24)';
      ctx.fillRect(txPx + 3 + ox, tyPx - 5, 8, 4);
      ctx.fillRect(txPx + 14 + ox, tyPx - 9, 6, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(txPx + 1 + ox, tyPx + 10, TILE_SIZE - 2, 4);

      // Glowing Ripe Fruit Blocks hanging on canopy (2..5)
      const fruits = tree.fruitCount ?? computeFruitCount(tree.tx, tree.ty, tree.blockId);
      const slots: Array<[number, number]> = [
        [4, -3],
        [20, -2],
        [12, 4],
        [5, 7],
        [21, 7],
      ];
      const fBob = Math.sin(this.elapsedTime * 4.2 + tree.tx) * 0.8;
      for (let i = 0; i < Math.min(fruits, slots.length); i++) {
        const [fx, fy] = slots[i];
        const drawX = Math.round(txPx + fx + ox);
        const drawY = Math.round(tyPx + fy + fBob);
        ctx.fillStyle = '#08141C';
        ctx.fillRect(drawX, drawY, 7, 7);
        ctx.fillStyle = i % 2 === 0 ? primary : fruitColor;
        ctx.fillRect(drawX + 1, drawY + 1, 5, 5);
        ctx.fillStyle = fruitColor;
        ctx.fillRect(drawX + 2, drawY + 2, 3, 3);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(drawX + 1, drawY + 1, 2, 1);
      }

      // Golden harvest sparkle glint on top
      const glint = Math.sin(this.elapsedTime * 5 + tree.tx * 1.4) * 1.5;
      ctx.fillStyle = tree.spliced ? '#7CE2F7' : '#FDE047';
      ctx.fillRect(cx - 2 + ox, tyPx - 16 + glint, 4, 4);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cx - 1 + ox, tyPx - 15 + glint, 2, 2);
    }

    // Progress bar for growing trees, or crisp floating tag when player stands close
    if (prog < 1) {
      ctx.fillStyle = 'rgba(8, 20, 28, 0.8)';
      ctx.fillRect(txPx + 3, tyPx - 7, TILE_SIZE - 6, 4);
      ctx.fillStyle = stage === 'sprout' ? '#34D399' : '#FBBF24';
      ctx.fillRect(txPx + 4, tyPx - 6, Math.max(1, Math.round((TILE_SIZE - 8) * prog)), 2);
    }
    if (this.phase === 'playing' && Math.hypot(playerCx - cx, playerCy - (tyPx + 12)) < TILE_SIZE * 1.85) {
      const label =
        stage === 'mature'
          ? `${parent?.name ?? 'Tree'} · READY!`
          : `${parent?.name ?? 'Tree'} (${formatRemainingGrowTime(tree, nowMs)})`;
      ctx.font = '700 7.5px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      const tw = Math.min(132, ctx.measureText(label).width + 8);
      const ly = stage === 'mature' ? tyPx - 20 : tyPx - 11;
      ctx.fillStyle = 'rgba(10, 30, 44, 0.84)';
      ctx.fillRect(cx - tw * 0.5, ly - 10, tw, 11);
      ctx.fillStyle = stage === 'mature' ? '#A7F3D0' : '#FDE68A';
      ctx.fillText(label, cx, ly - 2, 126);
    }
  }

  private drawAnimatedDoorsAndLiquids(
    ctx: CanvasRenderingContext2D,
    minTx: number,
    maxTx: number,
    minTy: number,
    maxTy: number
  ): void {
    const t = this.elapsedTime;
    const w = this.world.width;

    for (let ty = minTy; ty <= maxTy; ty++) {
      const row = ty * w;
      const py = ty * TILE_SIZE;
      for (let tx = minTx; tx <= maxTx; tx++) {
        const fgId = this.world.fg[row + tx];
        if (fgId === AIR_ID) continue;
        const px = tx * TILE_SIZE;

        // 1. Live animated Magma Lava (#34)
        if (fgId === 34) {
          const sameAbove = ty > 0 && this.world.fg[(ty - 1) * w + tx] === 34;
          const topWave = sameAbove ? 0 : Math.round(2 + Math.sin(t * 4.2 + tx * 1.1) * 1.4);
          // Deep molten body
          ctx.fillStyle = '#B91C1C';
          ctx.fillRect(px, py + topWave, TILE_SIZE, TILE_SIZE - topWave);
          ctx.fillStyle = '#7F1D1D';
          ctx.fillRect(px, py + 22, TILE_SIZE, 10);
          // Scrolling magma ribbons
          const shift1 = Math.floor((t * 14 + ty * 7) % TILE_SIZE);
          const shift2 = Math.floor((t * 9 + ty * 13) % TILE_SIZE);
          ctx.fillStyle = '#EA580C';
          ctx.fillRect(px + (shift1 % 16), py + 10, 12, 4);
          ctx.fillRect(px + ((shift1 + 18) % 22), py + 20, 10, 4);
          ctx.fillStyle = '#F97316';
          ctx.fillRect(px + ((24 - shift2 % 20)), py + 15, 11, 3);
          // Dark basalt crust chunks
          ctx.fillStyle = '#450A0A';
          ctx.fillRect(px + ((tx * 7 + 4) % 20), py + 12, 8, 3);
          ctx.fillRect(px + ((tx * 11 + 14) % 22), py + 24, 9, 4);
          // Glowing yellow hot veins
          ctx.fillStyle = '#FDE047';
          ctx.fillRect(px + ((shift1 + 2) % 22), py + 11, 6, 2);
          ctx.fillRect(px + ((22 - shift2 % 18)), py + 16, 5, 2);
          ctx.fillRect(px + ((shift1 + 12) % 24), py + 26, 6, 2);
          // Bubbling wavy surface crest when air is above
          if (!sameAbove) {
            ctx.fillStyle = '#450A0A';
            ctx.fillRect(px, py + topWave, TILE_SIZE, 2);
            ctx.fillStyle = '#F97316';
            ctx.fillRect(px, py + topWave + 2, TILE_SIZE, 4);
            ctx.fillStyle = '#FEF08A';
            const b1 = Math.floor(Math.sin(t * 5 + tx * 2.1) * 2);
            ctx.fillRect(px + 3, py + topWave + 2, 8, 2);
            ctx.fillRect(px + 17, py + topWave + 3, 10, 2);
            ctx.fillStyle = '#FEF9C3';
            ctx.fillRect(px + 5, py + topWave + 2, 4, 1);
            // Popping magma bubble crest
            if (b1 > 0) {
              ctx.fillStyle = '#FDE047';
              ctx.fillRect(px + 12 + (tx % 3) * 4, py + topWave - 2, 4, 4);
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(px + 13 + (tx % 3) * 4, py + topWave - 1, 2, 1);
            }
          }
          continue;
        }

        // 2. Live animated Spring Water (#36)
        if (fgId === 36) {
          const sameAbove = ty > 0 && this.world.fg[(ty - 1) * w + tx] === 36;
          const sameLeft = tx > 0 && this.world.fg[row + tx - 1] === 36;
          const sameRight = tx < w - 1 && this.world.fg[row + tx + 1] === 36;
          const topWave = sameAbove ? 0 : Math.round(2.5 + Math.sin(t * 3.8 + tx * 0.95) * 1.6);
          // Vivid layered cobalt-cerulean water body (unmistakable even against bright blue sky!)
          ctx.fillStyle = 'rgba(2, 132, 199, 0.88)';
          ctx.fillRect(px, py + topWave, TILE_SIZE, TILE_SIZE - topWave);
          ctx.fillStyle = 'rgba(3, 105, 161, 0.72)';
          ctx.fillRect(px, py + 14, TILE_SIZE, 18);
          ctx.fillStyle = 'rgba(7, 89, 133, 0.65)';
          ctx.fillRect(px, py + 24, TILE_SIZE, 8);
          // Scrolling light caustic ribbons
          const flow = Math.floor((t * 16 + ty * 9) % TILE_SIZE);
          ctx.fillStyle = 'rgba(125, 211, 252, 0.65)';
          ctx.fillRect(px + (flow % 18), py + 10, 11, 2);
          ctx.fillRect(px + ((flow + 14) % 20), py + 18, 10, 2);
          ctx.fillStyle = 'rgba(186, 230, 253, 0.52)';
          ctx.fillRect(px + ((20 - (flow % 18))), py + 25, 9, 2);
          // Rising animated air bubbles
          const bubY1 = py + 28 - Math.floor((t * 14 + tx * 11 + ty * 5) % 20);
          const bubY2 = py + 28 - Math.floor((t * 11 + tx * 23 + ty * 13) % 20);
          if (bubY1 > py + topWave + 4) {
            ctx.fillStyle = '#BAE6FD';
            ctx.fillRect(px + 7, bubY1, 3, 3);
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(px + 7, bubY1, 1, 1);
          }
          if (bubY2 > py + topWave + 4) {
            ctx.fillStyle = '#7DD3FC';
            ctx.fillRect(px + 22, bubY2, 3, 3);
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(px + 22, bubY2, 1, 1);
          }
          // Crisp dark shoreline edges & bright animated seafoam crest
          if (!sameLeft) {
            ctx.fillStyle = 'rgba(12, 74, 110, 0.75)';
            ctx.fillRect(px, py + topWave, 2, TILE_SIZE - topWave);
          }
          if (!sameRight) {
            ctx.fillStyle = 'rgba(12, 74, 110, 0.75)';
            ctx.fillRect(px + TILE_SIZE - 2, py + topWave, 2, TILE_SIZE - topWave);
          }
          if (!sameAbove) {
            for (let sx = 0; sx < TILE_SIZE; sx += 8) {
              const wy = Math.round(topWave + Math.sin(t * 4.5 + tx * 1.4 + sx * 0.22) * 1.1);
              ctx.fillStyle = '#0C4A6E';
              ctx.fillRect(px + sx, py + wy, 8, 2);
              ctx.fillStyle = '#E0F2FE';
              ctx.fillRect(px + sx, py + wy + 2, 8, 2);
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(px + sx + 1, py + wy + 2, 4, 1);
              ctx.fillStyle = '#38BDF8';
              ctx.fillRect(px + sx, py + wy + 4, 8, 2);
            }
          }
          continue;
        }

        // 3. Live animated Acid Pool (#117)
        if (fgId === 117) {
          const sameAbove = ty > 0 && this.world.fg[(ty - 1) * w + tx] === 117;
          const topWave = sameAbove ? 0 : Math.round(2 + Math.sin(t * 4.8 + tx * 1.3) * 1.3);
          ctx.fillStyle = '#65A30D';
          ctx.fillRect(px, py + topWave, TILE_SIZE, TILE_SIZE - topWave);
          ctx.fillStyle = '#3F6212';
          ctx.fillRect(px, py + 20, TILE_SIZE, 12);
          const flow = Math.floor((t * 15 + ty * 7) % 20);
          ctx.fillStyle = '#A3E635';
          ctx.fillRect(px + flow, py + 11, 10, 3);
          ctx.fillRect(px + (20 - flow), py + 21, 9, 3);
          ctx.fillStyle = '#ECFCCB';
          const bub = py + 26 - Math.floor((t * 16 + tx * 17) % 18);
          if (bub > py + topWave + 4) ctx.fillRect(px + 10 + (tx % 2) * 10, bub, 3, 3);
          if (!sameAbove) {
            ctx.fillStyle = '#1A2E05';
            ctx.fillRect(px, py + topWave, TILE_SIZE, 2);
            ctx.fillStyle = '#D9F99D';
            ctx.fillRect(px, py + topWave + 2, TILE_SIZE, 3);
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(px + 4, py + topWave + 2, 7, 1);
            ctx.fillRect(px + 19, py + topWave + 2, 6, 1);
          }
          continue;
        }

        // 4. Live animated Growtopia Doors & Entrances (open smoothly when player walks near/through!)
        const def = getBlock(fgId);
        if (def?.isDoor) {
          const key = lockTileKey(tx, ty);
          const open = this.doorOpenMap.get(key) ?? 0;
          const locked = !this.canActorPassDoor(tx, ty);
          const sprite = getBlockSprite(fgId);

          if (open <= 0.01) {
            if (sprite) ctx.drawImage(sprite, px, py, TILE_SIZE, TILE_SIZE);
            if (locked) {
              // Subtle red lock indicator on closed private entrance
              ctx.fillStyle = '#0F172A';
              ctx.fillRect(px + 12, py + 12, 8, 8);
              ctx.fillStyle = '#EF4444';
              ctx.fillRect(px + 13, py + 13, 6, 6);
              ctx.fillStyle = '#FECACA';
              ctx.fillRect(px + 15, py + 14, 2, 3);
            }
          } else if (fgId === 17 || fgId === 57) {
            // Main Door (#17) & Warp Portal (#57): draw casing + expanding radiant vortex when passing
            if (sprite) ctx.drawImage(sprite, px, py, TILE_SIZE, TILE_SIZE);
            const glowAlpha = (0.3 + open * 0.48 + Math.sin(t * 7) * 0.08).toFixed(2);
            ctx.fillStyle =
              fgId === 17 ? `rgba(165, 243, 252, ${glowAlpha})` : `rgba(94, 234, 212, ${glowAlpha})`;
            ctx.fillRect(px + 6, py + 6, TILE_SIZE - 12, TILE_SIZE - 10);
            ctx.fillStyle = `rgba(255, 255, 255, ${(open * 0.65).toFixed(2)})`;
            const pulseW = Math.round(4 + open * 8 + Math.sin(t * 9) * 1.5);
            ctx.fillRect(px + Math.round((TILE_SIZE - pulseW) * 0.5), py + 8, pulseW, TILE_SIZE - 14);
          } else if (fgId === 88) {
            // Portcullis Gate (#88): stone archway + dark open passage + iron grate raising upward!
            ctx.fillStyle = '#1C1917';
            ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
            ctx.fillStyle = '#57534E';
            ctx.fillRect(px, py, TILE_SIZE, 4);
            ctx.fillRect(px, py, 4, TILE_SIZE);
            ctx.fillRect(px + TILE_SIZE - 4, py, 4, TILE_SIZE);
            ctx.fillStyle = '#090D12';
            ctx.fillRect(px + 4, py + 4, TILE_SIZE - 8, TILE_SIZE - 6);
            // Raising iron grate clipped inside archway
            const gateH = Math.max(2, Math.round((TILE_SIZE - 6) * (1 - open * 0.85)));
            ctx.fillStyle = '#78716C';
            for (const bx of [8, 14, 20]) {
              ctx.fillRect(px + bx, py + 4, 2, gateH);
            }
            ctx.fillStyle = '#A8A29E';
            ctx.fillRect(px + 4, py + 4 + gateH - 2, TILE_SIZE - 8, 2);
            ctx.fillStyle = '#292524';
            ctx.fillRect(px, py + TILE_SIZE - 2, TILE_SIZE, 2);
          } else if (fgId === 89) {
            // Shoji Door (#89): warm lantern interior + sliding paper screen!
            ctx.fillStyle = '#451A03';
            ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
            ctx.fillStyle = '#29150A';
            ctx.fillRect(px + 4, py + 4, TILE_SIZE - 8, TILE_SIZE - 6);
            ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
            ctx.fillRect(px + 6, py + 6, TILE_SIZE - 12, TILE_SIZE - 10);
            const panelW = Math.max(3, Math.round((TILE_SIZE - 8) * (1 - open * 0.78)));
            ctx.fillStyle = '#FEF3C7';
            ctx.fillRect(px + 4, py + 4, panelW, TILE_SIZE - 6);
            ctx.fillStyle = '#78350F';
            ctx.fillRect(px + 4 + panelW - 2, py + 4, 2, TILE_SIZE - 6);
            ctx.fillRect(px + 4, py + 14, panelW, 2);
            ctx.fillStyle = '#451A03';
            ctx.fillRect(px, py + TILE_SIZE - 2, TILE_SIZE, 2);
          } else {
            // Hinged Growtopia Doors & Entrances (#16, #85, #86, #87, #90, #91):
            // Draw outer frame, recessed open doorway cavity & inward-swinging door leaf!
            ctx.fillStyle = def.accentColor || '#1E293B';
            ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
            // Frame highlight
            ctx.fillStyle = def.id === 16 ? '#B6C6D1' : def.detailColor || '#94A3B8';
            ctx.fillRect(px, py, TILE_SIZE, 3);
            ctx.fillRect(px + 1, py + 2, 3, TILE_SIZE - 4);
            ctx.fillRect(px + TILE_SIZE - 4, py + 2, 3, TILE_SIZE - 4);
            // Open dark passage interior with subtle warm/violet depth sheen
            ctx.fillStyle = '#091119';
            ctx.fillRect(px + 4, py + 4, TILE_SIZE - 8, TILE_SIZE - 6);
            ctx.fillStyle =
              fgId === 91
                ? 'rgba(168, 85, 247, 0.24)'
                : fgId === 90
                ? 'rgba(250, 204, 21, 0.22)'
                : 'rgba(125, 211, 252, 0.14)';
            ctx.fillRect(px + 6, py + 6, TILE_SIZE - 12, TILE_SIZE - 10);
            // Perspective-foreshortened swinging door leaf attached to left jamb
            const leafW = Math.max(4, Math.round((TILE_SIZE - 8) * (1 - open * 0.72)));
            const leafDrop = Math.round(open * 2);
            ctx.fillStyle = def.baseColor;
            ctx.fillRect(px + 4, py + 4 + leafDrop, leafW, TILE_SIZE - 6 - leafDrop);
            // Inner shade & bevel on swinging edge
            ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
            ctx.fillRect(px + 4 + Math.max(1, leafW - 2), py + 4 + leafDrop, 2, TILE_SIZE - 6 - leafDrop);
            // Brass/glowing door knob staying near swinging edge
            ctx.fillStyle = def.detailColor || '#FDE047';
            ctx.fillRect(px + 4 + Math.max(1, leafW - 4), py + 15, 2, 3);
            // Threshold bottom sill
            ctx.fillStyle = def.accentColor || '#1E293B';
            ctx.fillRect(px, py + TILE_SIZE - 3, TILE_SIZE, 3);
          }
        }
      }
    }
  }

  private drawWaterForegroundSheen(
    ctx: CanvasRenderingContext2D,
    minTx: number,
    maxTx: number,
    minTy: number,
    maxTy: number
  ): void {
    const t = this.elapsedTime;
    const w = this.world.width;
    for (let ty = minTy; ty <= maxTy; ty++) {
      const row = ty * w;
      const py = ty * TILE_SIZE;
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (this.world.fg[row + tx] !== 36) continue;
        const px = tx * TILE_SIZE;
        const sameAbove = ty > 0 && this.world.fg[(ty - 1) * w + tx] === 36;
        const topWave = sameAbove ? 0 : Math.round(2.5 + Math.sin(t * 3.8 + tx * 0.95) * 1.6);
        ctx.fillStyle = 'rgba(14, 165, 233, 0.28)';
        ctx.fillRect(px, py + topWave, TILE_SIZE, TILE_SIZE - topWave);
        if (!sameAbove) {
          ctx.fillStyle = 'rgba(224, 242, 254, 0.65)';
          ctx.fillRect(px, py + topWave + 2, TILE_SIZE, 2);
        }
      }
    }
  }

  private drawWorldPropsOverlays(ctx: CanvasRenderingContext2D): void {
    const pCx = this.player.x + this.player.w * 0.5;
    const pCy = this.player.y + this.player.h * 0.5;

    // 1. Live Growtopia two-color Seed Trees & Gem Saplings
    if (this.plantedTrees.size > 0) {
      const now = Date.now();
      for (const tree of this.plantedTrees.values()) {
        const fgAt = this.world.fg[tree.ty * this.world.width + tree.tx];
        if (isSeedId(fgAt)) {
          this.drawGrowtopiaTree(ctx, tree, now, pCx, pCy);
          continue;
        }
        // Classic Gem Sapling (#32) bar / glint
        const txPx = tree.tx * TILE_SIZE;
        const tyPx = tree.ty * TILE_SIZE;
        const prog = getTreeProgress(tree, now);
        if (prog < 1) {
          ctx.fillStyle = 'rgba(8, 20, 28, 0.75)';
          ctx.fillRect(txPx + 4, tyPx - 6, TILE_SIZE - 8, 4);
          ctx.fillStyle = prog >= 0.45 ? '#34D399' : '#FBBF24';
          ctx.fillRect(txPx + 5, tyPx - 5, Math.max(1, Math.round((TILE_SIZE - 10) * prog)), 2);
        } else {
          const bob = Math.sin(this.elapsedTime * 5 + tree.tx) * 2;
          ctx.fillStyle = '#FDE047';
          ctx.fillRect(txPx + 14, tyPx - 7 + bob, 4, 4);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(txPx + 15, tyPx - 6 + bob, 2, 2);
        }
      }
    }

    // 2. Subtle diegetic "EXIT" label above Main Door
    const sx = (this.world.spawnX + 0.5) * TILE_SIZE;
    const sy = this.world.spawnY * TILE_SIZE - 6;
    ctx.font = '700 8px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8, 20, 28, 0.72)';
    ctx.fillRect(sx - 18, sy - 9, 36, 11);
    ctx.fillStyle = '#FDE68A';
    ctx.fillText('EXIT', sx, sy - 1);

    // 3. Labels on configured Growtopia Doors / Portals
    for (const d of this.doors.values()) {
      const fg = this.world.fg[d.ty * this.world.width + d.tx];
      if (!getBlock(fg)?.isDoor) continue;
      if (!d.label && !d.destination) continue;
      const dx = (d.tx + 0.5) * TILE_SIZE;
      const dy = d.ty * TILE_SIZE - 5;
      const close = this.phase === 'playing' && Math.hypot(pCx - dx, pCy - (d.ty + 0.5) * TILE_SIZE) < TILE_SIZE * 1.4;
      const caption = close && d.destination ? `↑ ${d.label || d.destination}` : d.label || d.destination;
      ctx.font = '700 7.5px "Outfit", sans-serif';
      const tw = Math.min(92, ctx.measureText(caption).width + 8);
      ctx.fillStyle = close ? 'rgba(18, 72, 98, 0.94)' : 'rgba(8, 20, 28, 0.68)';
      ctx.fillRect(dx - tw * 0.5, dy - 10, tw, 11);
      if (close) {
        ctx.strokeStyle = '#7CE2F7';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(dx - tw * 0.5, dy - 10, tw, 11);
      }
      ctx.fillStyle = close ? '#7CE2F7' : '#E2F5FF';
      ctx.fillText(caption, dx, dy - 2, 86);
    }

    // 4. Diegetic Signboard / Bulletin Board floating banner when player stands near
    if (this.phase === 'playing') {
      for (const [key, text] of Object.entries(this.signs)) {
        const [txStr, tyStr] = key.split(',');
        const tx = Number(txStr);
        const ty = Number(tyStr);
        const signFg = this.world.fg[ty * this.world.width + tx];
        if (signFg !== 18 && signFg !== 94) continue;
        const bx = (tx + 0.5) * TILE_SIZE;
        const by = ty * TILE_SIZE - 10;
        if (Math.hypot(pCx - bx, pCy - by) < TILE_SIZE * 3.1) {
          ctx.font = '600 8.5px "Plus Jakarta Sans", sans-serif';
          const tw = Math.min(210, ctx.measureText(text).width + 12);
          ctx.fillStyle = 'rgba(11, 27, 36, 0.88)';
          ctx.fillRect(bx - tw * 0.5, by - 13, tw, 15);
          ctx.strokeStyle = '#C89457';
          ctx.lineWidth = 1;
          ctx.strokeRect(bx - tw * 0.5, by - 13, tw, 15);
          ctx.fillStyle = '#FFF7E1';
          ctx.fillText(text, bx, by - 3, 200);
        }
      }
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    const cx = p.x + p.w * 0.5;
    const footY = p.y + p.h;
    const roleMeta = ROLE_META[p.role];

    const emote = this.activeEmote;

    // Contact shadow on ground
    if (p.grounded && !this.modFlags.invis) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.ellipse(cx, footY, 10, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mod Fly / Ghost jetpack glow trail under feet
    if ((this.modFlags.fly || this.modFlags.ghost) && !this.modFlags.invis) {
      const glowR = 9 + Math.sin(this.elapsedTime * 12) * 2;
      ctx.fillStyle = this.modFlags.ghost ? 'rgba(167, 139, 250, 0.35)' : 'rgba(56, 189, 248, 0.38)';
      ctx.beginPath();
      ctx.ellipse(cx, footY + 2, glowR, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cursed aura behind avatar
    if (this.modFlags.cursed) {
      ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
      ctx.beginPath();
      ctx.ellipse(cx, footY - 16, 16 + Math.sin(this.elapsedTime * 8) * 2, 20, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    if (this.modFlags.invis || this.modFlags.ghost) {
      ctx.globalAlpha = this.modFlags.invis ? 0.36 : 0.68;
    }
    const emoteOffsetX = emote === 'no' ? Math.sin(this.elapsedTime * 20) * 2.2 : emote === 'dance' ? Math.sin(this.elapsedTime * 11) * 2.4 : 0;
    const emoteHopY =
      emote === 'dance'
        ? Math.abs(Math.sin(this.elapsedTime * 11)) * 4
        : emote === 'cheer' || emote === 'laugh'
        ? Math.abs(Math.sin(this.elapsedTime * 14)) * 2.5
        : emote === 'yes'
        ? Math.sin(this.elapsedTime * 16) * 1.2
        : 0;
    ctx.translate(cx + emoteOffsetX, footY - emoteHopY);
    if (emote === 'dance') {
      ctx.rotate(Math.sin(this.elapsedTime * 11) * 0.08);
    } else if (emote === 'sleep') {
      ctx.rotate(0.06);
    }
    ctx.scale(p.scaleX * p.facing, p.scaleY);

    const walkBob = p.grounded && Math.abs(p.vx) > 8 ? Math.abs(Math.sin(p.walkDist * 0.14)) * 2.2 : 0;
    const legSwing =
      emote === 'dance'
        ? Math.sin(this.elapsedTime * 11) * 4
        : p.grounded && Math.abs(p.vx) > 8
        ? Math.sin(p.walkDist * 0.14) * 3.5
        : 0;
    const isHurt = p.hurtTimer > 0 && Math.floor(p.hurtTimer * 24) % 2 === 0;

    // V2 Back Accessory (Angel Wings / Golden Wings) behind body
    if (this.avatarAccessory === 'angel_wings' || this.avatarAccessory === 'gold_wings') {
      const flap = Math.sin(this.elapsedTime * (p.grounded ? 3.5 : 14)) * (p.grounded ? 1.5 : 3.2);
      const isGold = this.avatarAccessory === 'gold_wings';
      ctx.fillStyle = '#0A1620';
      ctx.fillRect(-19, -22 - walkBob + flap, 12, 11);
      ctx.fillStyle = isGold ? '#F59E0B' : '#E2E8F0';
      ctx.fillRect(-18, -21 - walkBob + flap, 10, 9);
      ctx.fillStyle = isGold ? '#FEF08A' : '#FFFFFF';
      ctx.fillRect(-17, -20 - walkBob + flap, 8, 4);
      ctx.fillStyle = isGold ? '#D97706' : '#CBD5E1';
      ctx.fillRect(-16, -13 - walkBob + flap, 6, 3);
    }

    // Legs / Boots
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-7 + legSwing, -6, 6, 6);
    ctx.fillRect(1 - legSwing, -6, 6, 6);
    ctx.fillStyle = '#334155';
    ctx.fillRect(-6 + legSwing, -5, 4, 3);
    ctx.fillRect(2 - legSwing, -5, 4, 3);

    // Body / Tunic
    ctx.fillStyle = '#0A1620';
    ctx.fillRect(-9, -18 - walkBob, 18, 13);
    ctx.fillStyle = isHurt ? '#FCA5A5' : p.avatarColor;
    ctx.fillRect(-7, -16 - walkBob, 14, 10);
    // Belt accent
    ctx.fillStyle = roleMeta.color;
    ctx.fillRect(-7, -9 - walkBob, 14, 2);

    // Head (classic chunky Growtopia silhouette)
    ctx.fillStyle = '#0A1620';
    ctx.fillRect(-10, -31 - walkBob, 20, 15);
    ctx.fillStyle = isHurt ? '#FEE2E2' : emote === 'mad' || emote === 'furious' ? '#FCA5A5' : '#F6C8A0';
    ctx.fillRect(-8, -29 - walkBob, 16, 12);

    // Hair tuft
    ctx.fillStyle = '#2B1D14';
    ctx.fillRect(-9, -32 - walkBob, 18, 5);
    ctx.fillRect(-10, -29 - walkBob, 3, 5);
    ctx.fillRect(4, -34 - walkBob, 4, 3);

    // Role Crown / Crest for privileged accounts
    if (p.role === 'owner' || p.role === 'admin' || p.role === 'moderator' || p.role === 'vip') {
      ctx.fillStyle = '#0A1620';
      ctx.fillRect(-7, -38 - walkBob, 14, 6);
      ctx.fillStyle = roleMeta.color;
      ctx.fillRect(-6, -36 - walkBob, 12, 3);
      ctx.fillRect(-6, -38 - walkBob, 3, 2);
      ctx.fillRect(-1.5, -39 - walkBob, 3, 3);
      ctx.fillRect(3, -38 - walkBob, 3, 2);
    }

    // V2 Floating Emerald Halo accessory
    if (this.avatarAccessory === 'emerald_halo') {
      const hBob = Math.sin(this.elapsedTime * 4) * 1.4;
      const hy = p.role === 'player' ? -38 : -43;
      ctx.fillStyle = '#064E3B';
      ctx.fillRect(-9, hy - walkBob + hBob, 18, 4);
      ctx.fillStyle = '#34D399';
      ctx.fillRect(-8, hy + 1 - walkBob + hBob, 16, 2);
      ctx.fillStyle = '#A7F3D0';
      ctx.fillRect(-5, hy + 1 - walkBob + hBob, 6, 1);
    }

    // Expressive Growtopia Eyes & Emote Faces
    const blinking = Math.sin(this.elapsedTime * 0.9) > 0.985;
    if (emote === 'cool') {
      // Iconic pixel sunglasses!
      ctx.fillStyle = '#020617';
      ctx.fillRect(-2, -25 - walkBob, 10, 4);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(-1, -24 - walkBob, 2, 1);
      ctx.fillRect(5, -24 - walkBob, 2, 1);
    } else if (emote === 'love' || emote === 'kiss') {
      ctx.fillStyle = '#F43F5E';
      ctx.fillRect(-1, -25 - walkBob, 3, 3);
      ctx.fillRect(4, -25 - walkBob, 3, 3);
      ctx.fillStyle = '#FDA4AF';
      ctx.fillRect(0, -25 - walkBob, 1, 1);
      ctx.fillRect(5, -25 - walkBob, 1, 1);
    } else if (emote === 'sleep' || emote === 'fp' || blinking) {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-1, -23 - walkBob, 3, 1);
      ctx.fillRect(4, -23 - walkBob, 3, 1);
    } else if (emote === 'laugh' || emote === 'smile' || emote === 'cheer') {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-1, -24 - walkBob, 3, 2);
      ctx.fillRect(4, -24 - walkBob, 3, 2);
      // Big happy mouth
      ctx.fillStyle = '#7F1D1D';
      ctx.fillRect(0, -20 - walkBob, 6, 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(1, -20 - walkBob, 4, 1);
    } else if (emote === 'wink') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-1, -25 - walkBob, 4, 4);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(1, -24 - walkBob, 2, 3);
      ctx.fillRect(4, -23 - walkBob, 4, 1);
    } else if (emote === 'cry') {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-1, -24 - walkBob, 3, 2);
      ctx.fillRect(4, -24 - walkBob, 3, 2);
      // Animated streaming blue tears
      const tearY = Math.floor((this.elapsedTime * 14) % 4);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(0, -22 - walkBob, 2, 3 + tearY * 0.5);
      ctx.fillRect(5, -22 - walkBob, 2, 3 + ((tearY + 2) % 4) * 0.5);
    } else if (emote === 'mad' || emote === 'furious') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-1, -24 - walkBob, 4, 3);
      ctx.fillRect(4, -24 - walkBob, 4, 3);
      ctx.fillStyle = emote === 'furious' ? '#DC2626' : '#0F172A';
      ctx.fillRect(1, -23 - walkBob, 2, 2);
      ctx.fillRect(6, -23 - walkBob, 2, 2);
      // Angled eyebrows
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-1, -26 - walkBob, 3, 1);
      ctx.fillRect(1, -25 - walkBob, 2, 1);
      ctx.fillRect(5, -26 - walkBob, 3, 1);
      ctx.fillRect(4, -25 - walkBob, 2, 1);
    } else if (emote === 'omg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-2, -26 - walkBob, 5, 5);
      ctx.fillRect(4, -26 - walkBob, 5, 5);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, -24 - walkBob, 2, 2);
      ctx.fillRect(6, -24 - walkBob, 2, 2);
      ctx.fillRect(2, -20 - walkBob, 3, 2);
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-1, -25 - walkBob, 4, 4);
      ctx.fillRect(4, -25 - walkBob, 4, 4);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(1, -24 - walkBob, 2, 3);
      ctx.fillRect(6, -24 - walkBob, 2, 3);
    }

    // Duct Tape (Mod /mute visual across mouth!)
    if (this.modFlags.muted) {
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(-1, -21 - walkBob, 9, 3);
      ctx.fillStyle = '#475569';
      ctx.fillRect(1, -20 - walkBob, 5, 1);
    }

    // Punching / Waving / Dancing / Dabbing Arm
    const punchPhase = p.punchTimer > 0 ? Math.sin((p.punchTimer / 0.18) * Math.PI) : 0;
    const armReach = punchPhase * 11;
    let armY = -15 - walkBob;
    let armX = 4 + armReach;
    if (p.punchTimer <= 0) {
      if (emote === 'wave') {
        armY = -25 - walkBob + Math.sin(this.elapsedTime * 16) * 2.5;
        armX = 7;
      } else if (emote === 'cheer' || emote === 'dance') {
        armY = -23 - walkBob + Math.sin(this.elapsedTime * 13) * 3;
        armX = 6;
        ctx.fillStyle = '#0A1620';
        ctx.fillRect(-12, -23 - walkBob - Math.sin(this.elapsedTime * 13) * 3, 6, 5);
        ctx.fillStyle = '#F6C8A0';
        ctx.fillRect(-11, -22 - walkBob - Math.sin(this.elapsedTime * 13) * 3, 4, 3);
      } else if (emote === 'dab') {
        armY = -24 - walkBob;
        armX = 8;
        ctx.fillStyle = '#0A1620';
        ctx.fillRect(-2, -24 - walkBob, 7, 4);
        ctx.fillStyle = '#F6C8A0';
        ctx.fillRect(-1, -23 - walkBob, 5, 2);
      } else if (emote === 'fp') {
        armY = -24 - walkBob;
        armX = 2;
      }
    }
    ctx.fillStyle = '#0A1620';
    ctx.fillRect(armX, armY, 7, 6);
    ctx.fillStyle = '#F6C8A0';
    ctx.fillRect(armX + 1, armY + 1, 5, 4);

    ctx.restore();

    // Moderator /freeze translucent ice block overlay
    if (this.modFlags.frozen) {
      ctx.fillStyle = 'rgba(125, 211, 252, 0.42)';
      ctx.fillRect(p.x - 4, p.y - 6, p.w + 8, p.h + 8);
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 2;
      ctx.strokeRect(p.x - 4, p.y - 6, p.w + 8, p.h + 8);
    }

    // Floating Nameplate + Role Tag + Growtopia Speech / Emote Bubble
    if (this.phase !== 'title') {
      const label = p.role === 'player' ? p.displayName : `[${roleMeta.shortLabel}] ${p.displayName}`;
      const labelY = p.y - (p.role === 'player' ? 10 : 17);
      ctx.font = '700 9.5px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(6, 16, 24, 0.9)';
      ctx.strokeText(label, cx, labelY);
      ctx.fillStyle = roleMeta.nameColor;
      ctx.fillText(label, cx, labelY);

      const emDef = emote ? getEmoteById(emote) : undefined;
      const bubbleText = this.speechBubbleText || (emDef ? `${emDef.symbol} ${emDef.label}` : '');
      if (bubbleText) {
        ctx.font = '700 8.5px "Outfit", sans-serif';
        const maxW = 148;
        const measured = Math.min(maxW, ctx.measureText(bubbleText).width);
        const bw = Math.max(28, measured + 12);
        const bh = 15;
        const bx = Math.round(cx - bw * 0.5);
        const by = Math.round(labelY - 26 - Math.sin(this.elapsedTime * 4) * 1.1);
        ctx.fillStyle = 'rgba(8, 28, 42, 0.9)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = this.speechBubbleText ? '#7CE2F7' : emDef?.color ?? '#FEF08A';
        ctx.lineWidth = 1.3;
        ctx.strokeRect(bx, by, bw, bh);
        // Little bubble pointer tail
        ctx.fillStyle = 'rgba(8, 28, 42, 0.9)';
        ctx.fillRect(Math.round(cx - 2), by + bh, 4, 3);
        ctx.fillStyle = this.speechBubbleText ? '#FFFFFF' : emDef?.color ?? '#FEF08A';
        ctx.fillText(bubbleText, cx, by + 10.5, maxW);
      }
    }
  }
}
