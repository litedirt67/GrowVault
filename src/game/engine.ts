import {
  AIR_ID,
  canBlockHaveSeed,
  getBlock,
  getBlockIdForSeed,
  getSeedIdForBlock,
  isSeedId,
  type BlockDefinition,
} from '../assets/blocks/index';
import { createCustomNpc, createWorldNpcs, updateNpcs, type NpcActor, type NpcKind } from './npc';
import type { RemotePlayerState } from './realtimeClient';
import { getBlockSprite, prebakeBlockAtlas } from '../assets/sprites/blockSpriteCache';
import { drawPixelFish, getRodPalette } from '../assets/sprites/pixelGearSprites';
import { soundEngine } from '../assets/audio/soundEngine';
import {
  doesPlayerTouchDrop,
  doesTileOverlapPlayer,
  findClearSpawnTile,
  isPlayerTrappedInSolid,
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
import { isDisplayBoxBlock, makeDisplayBoxKey, type DisplayBoxData } from './displayBox';
import {
  absorbDropIntoCollector,
  canCollectorAttractDrop,
  clearCollectorFilter,
  consumeOneFromCollectorRemote,
  createDefaultCollector,
  depositToCollector,
  getCollectorKind,
  getCollectorLabel,
  getCollectorRadiusTiles,
  makeCollectorKey,
  withdrawFromCollector,
  type CollectorKind,
  type CollectorMachineData,
} from './collectors';
import { getFishCatchEffect, rollFishCatch, type ActiveFishingState } from './fishing';
import { getItemRarityStyle } from './rarity';
import { getEmoteById } from './commands';
import {
  computeGearBonuses,
  getActiveRodVisual,
  getEquipDramaticEffect,
  getStarterEquippedGear,
  getWearable,
  type ComputedGearBonuses,
  type EquippedGear,
  type VfxQuality,
} from './wearables';
import type { AvatarAccessory } from './shop';
import type {
  EmoteId,
  FishCatchEvent,
  GamePhase,
  HudSnapshot,
  NearbyDoorInfo,
  PlayerActor,
  PlayerModFlags,
  Role,
  SupporterTier,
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
  onFishCatch?: (event: FishCatchEvent) => void;
  onGainWearable?: (wearableId: string) => void;
  onInteractNpc?: (npc: NpcActor) => void;
  onTileDelta?: (tx: number, ty: number, fg?: number, bg?: number) => void;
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
    skyTop: '#26A0E8',
    skyMid: '#68CCF8',
    skyBottom: '#CEF3FF',
    sunColor: '#FFF6A8',
    sunGlow: 'rgba(255, 241, 148, 0.36)',
    cloudColor: '#FFFFFF',
    cloudShade: '#C8ECFA',
    hillFar: '#5DBDD4',
    hillNear: '#45A967',
    stars: false,
  },
  harvest: {
    skyTop: '#279BC8',
    skyMid: '#6EC8D2',
    skyBottom: '#F7F1CC',
    sunColor: '#FFE892',
    sunGlow: 'rgba(255, 224, 110, 0.36)',
    cloudColor: '#FFFDF5',
    cloudShade: '#DDE8D4',
    hillFar: '#66AE8A',
    hillNear: '#45945C',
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

const MAX_PARTICLES = 420;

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
  private punchHandAlt = false;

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
  private npcs: NpcActor[] = [];
  private remotePlayers = new Map<string, RemotePlayerState>();
  private serverGemMultiplier = 1;
  private serverSpeedMultiplier = 1;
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
  private supporterTier: SupporterTier = 'none';
  private signs: Record<string, string> = {};
  private displayBoxes = new Map<string, DisplayBoxData>();
  private collectors = new Map<string, CollectorMachineData>();
  private activeRemoteTileKey: string | null = null;
  private lastRemoteSignature = '';
  private activeFishing: ActiveFishingState | null = null;
  private fishingRippleAccum = 0;
  private nextFishCatchId = 1;
  private lastFishingHudState: 'idle' | 'waiting' | 'bite' = 'idle';

  // V3.6 Player Health, Death, Respawn & Dramatic VFX (shockwaves + screen flash)
  private readonly maxHp = 100;
  private hp = 100;
  private lastPushedHp = 100;
  private isDead = false;
  private respawnTimer = 0;
  private lastRespawnTenths = 0;
  private deathCause = '';
  private respawnShieldTimer = 0;
  private hazardCooldown = 0;
  private hpRegenDelay = 0;
  private screenFlash = { color: '#FFFFFF', alpha: 0, decay: 1.4 };
  private shockwaves: Array<{
    x: number;
    y: number;
    r: number;
    maxR: number;
    color: string;
    lineWidth: number;
    life: number;
    maxLife: number;
  }> = [];

  // V3.7 Equipable Wearables (7 slots), Dramatic Equip Beam, Weapon Slashes & VFX Quality
  private equippedGear: EquippedGear = getStarterEquippedGear();
  private gearBonuses: ComputedGearBonuses = computeGearBonuses(this.equippedGear);
  private vfxQuality: VfxQuality = 'normal';
  private ambientVfxAccum = 0;
  private equipBeam: {
    color: string;
    accent: string;
    width: number;
    life: number;
    maxLife: number;
  } | null = null;
  private slashArcs: Array<{
    x: number;
    y: number;
    facing: 1 | -1;
    angle: number;
    color: string;
    accent: string;
    radius: number;
    life: number;
    maxLife: number;
  }> = [];

  // V3.8 Physical Leaping Pixel Fish, Water Geysers, Forked Sky Lightning & Dahsyat Aura Farming VFX
  private leapingFishes: Array<{
    fishId: string;
    name: string;
    rarity: number;
    tier: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';
    color: string;
    glow: string;
    startX: number;
    startY: number;
    apexX: number;
    apexY: number;
    targetScale: number;
    elapsed: number;
    launchDur: number;
    hoverDur: number;
    absorbDur: number;
    facing: 1 | -1;
    label: string;
    absorbed: boolean;
    dropletAccum: number;
  }> = [];
  private waterGeysers: Array<{
    x: number;
    y: number;
    height: number;
    maxHeight: number;
    width: number;
    color: string;
    foamColor: string;
    life: number;
    maxLife: number;
  }> = [];
  private lightningBolts: Array<{
    points: Array<{ x: number; y: number }>;
    branches: Array<Array<{ x: number; y: number }>>;
    color: string;
    core: string;
    width: number;
    life: number;
    maxLife: number;
    delay: number;
    playedSfx: boolean;
  }> = [];
  private auraFarming: {
    tier: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';
    primary: string;
    secondary: string;
    glow: string;
    life: number;
    maxLife: number;
    peakLife: number;
    maxPeakLife: number;
    vignetteMax: number;
    pulseAccum: number;
    sparkAccum: number;
    afterimageAccum: number;
  } | null = null;
  private afterimages: Array<{
    x: number;
    y: number;
    facing: 1 | -1;
    color: string;
    secondary: string;
    life: number;
    maxLife: number;
  }> = [];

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
    this.npcs = createWorldNpcs(initialWorld.name, initialWorld.width, initialWorld);
    this.ensurePlayerUnstuck();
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
      this.collectors.clear();
    } else {
      for (const [key, machine] of this.collectors.entries()) {
        const idx = machine.ty * this.world.width + machine.tx;
        const fgAt = idx >= 0 && idx < this.world.fg.length ? this.world.fg[idx] : AIR_ID;
        if (getCollectorKind(fgAt) !== machine.kind) {
          this.collectors.delete(key);
          if (this.activeRemoteTileKey === key) {
            this.activeRemoteTileKey = null;
          }
        }
      }
    }

    const nowMs = Date.now();
    // 1. Scan foreground for seed trees & locks
    const areaLockCoords: Array<{ tx: number; ty: number; id: number }> = [];
    for (let ty = 0; ty < this.world.height; ty++) {
      const row = ty * this.world.width;
      for (let tx = 0; tx < this.world.width; tx++) {
        const fgId = this.world.fg[row + tx];
        if (fgId === AIR_ID) continue;

        const cKind = getCollectorKind(fgId);
        if (cKind) {
          const cKey = makeCollectorKey(tx, ty);
          if (!this.collectors.has(cKey)) {
            this.collectors.set(
              cKey,
              createDefaultCollector(tx, ty, fgId, this.world.ownerId, this.world.ownerName)
            );
          }
        }

        if (isSeedId(fgId)) {
          const seedDef = getBlock(fgId);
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
          } else if (seedDef?.seedOfWearable) {
            const tileKey = makeTileKey(tx, ty);
            const dur = computeTreeGrowDurationMs(fgId);
            this.plantedTrees.set(tileKey, {
              tileKey,
              tx,
              ty,
              blockId: fgId,
              plantedAtMs: nowMs - dur - 1000,
              growDurationMs: dur,
              fruitCount: 1,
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

    const isSolidAt = (nx: number, ny: number): boolean => {
      if (nx < 0 || nx >= this.world.width || ny < 0 || ny >= this.world.height) return true;
      const nid = this.world.fg[ny * this.world.width + nx];
      if (nid === AIR_ID || isSeedId(nid) || nid === 34 || nid === 36 || nid === 117) return false;
      const ndef = getBlock(nid);
      return ndef?.collision === 'solid' && !ndef.isDoor && !ndef.isLock;
    };

    const fgId = this.world.fg[idx];
    // Planted seed trees, animated liquids (#34 Lava, #36 Water, #117 Acid) & pass-through doors render live!
    const isDynamicTile =
      isSeedId(fgId) || fgId === 34 || fgId === 36 || fgId === 117 || getBlock(fgId)?.isDoor === true;
    if (fgId !== AIR_ID && !isDynamicTile) {
      const sp = getBlockSprite(fgId);
      if (sp) wctx.drawImage(sp, px, py);

      // Authentic Growtopia auto-tiling exterior contour rim on solid blocks touching open space
      const fgDef = getBlock(fgId);
      if (fgDef?.collision === 'solid' && !fgDef.isLock) {
        const solidTop = isSolidAt(tx, ty - 1);
        const solidBot = isSolidAt(tx, ty + 1);
        const solidLeft = isSolidAt(tx - 1, ty);
        const solidRight = isSolidAt(tx + 1, ty);
        wctx.fillStyle = 'rgba(10, 14, 18, 0.56)';
        if (!solidTop) wctx.fillRect(px, py, 16, 1);
        if (!solidBot) wctx.fillRect(px, py + 15, 16, 1);
        if (!solidLeft) wctx.fillRect(px, py, 1, 16);
        if (!solidRight) wctx.fillRect(px + 15, py, 1, 16);
        // Subtle sunlit top inner bevel when open sky is above
        if (!solidTop) {
          wctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
          wctx.fillRect(px + (solidLeft ? 0 : 1), py + 1, 16 - (solidLeft ? 0 : 1) - (solidRight ? 0 : 1), 1);
        }
      }
    }

    // Contact shadows cast by adjacent solid blocks onto air / cave background (iconic Growtopia depth!)
    if (fgId === AIR_ID || isDynamicTile) {
      if (ty > 0 && isSolidAt(tx, ty - 1)) {
        wctx.fillStyle = bgId !== AIR_ID ? 'rgba(6, 10, 14, 0.34)' : 'rgba(6, 10, 14, 0.22)';
        wctx.fillRect(px, py, 16, 2);
      }
      if (tx > 0 && isSolidAt(tx - 1, ty) && bgId !== AIR_ID) {
        wctx.fillStyle = 'rgba(6, 10, 14, 0.18)';
        wctx.fillRect(px, py, 2, 16);
      }
    }
  }

  private paintTileWithNeighbors(tx: number, ty: number): void {
    this.paintCachedTile(tx, ty);
    this.paintCachedTile(tx, ty - 1);
    this.paintCachedTile(tx, ty + 1);
    this.paintCachedTile(tx - 1, ty);
    this.paintCachedTile(tx + 1, ty);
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

  public setSupporterTier(tier: SupporterTier): void {
    this.supporterTier = tier;
  }

  public showPlayerFloatingText(text: string, color = '#FEF08A'): void {
    const cx = this.player.x + this.player.w * 0.5;
    const cy = this.player.y - 24;
    this.addFloatingText(cx, cy, text, color);
  }

  public setVfxQuality(quality: VfxQuality): void {
    this.vfxQuality = quality;
  }

  public setCameraZoom(zoom: number): void {
    const safe = Math.max(1.05, Math.min(2.0, Number.isFinite(zoom) ? zoom : 1.45));
    this.zoom = safe;
  }

  private getVfxScale(): number {
    if (this.vfxQuality === 'low') return 0.45;
    if (this.vfxQuality === 'max') return 1.4;
    return 1.0;
  }

  private isRodEquipped(): boolean {
    return getWearable(this.equippedGear.hand)?.subtype === 'rod';
  }

  public setEquippedGear(gear: EquippedGear, newlyEquippedId?: string | null): void {
    const hadRod = this.isRodEquipped();
    this.equippedGear = { ...gear };
    this.gearBonuses = computeGearBonuses(this.equippedGear);
    const hasRodNow = this.isRodEquipped();
    if (hadRod && !hasRodNow && this.activeFishing) {
      this.activeFishing = null;
      this.pushHud(true);
    }

    if (!newlyEquippedId || this.phase === 'title') return;
    const item = getWearable(newlyEquippedId);
    if (!item) return;

    const fx = getEquipDramaticEffect(item.rarity);
    const scale = this.getVfxScale();
    const px = this.player.x + this.player.w * 0.5;
    const py = this.player.y + this.player.h * 0.5;

    soundEngine.play(fx.soundName);
    this.trauma = Math.min(1, this.trauma + fx.trauma * (this.vfxQuality === 'low' ? 0.4 : 1));
    this.triggerScreenFlash(item.glowColor, fx.flashAlpha * Math.min(1.25, scale), 1.05);

    this.equipBeam = {
      color: item.glowColor,
      accent: item.secondaryColor,
      width: fx.beamWidth,
      life: fx.beamDuration,
      maxLife: fx.beamDuration,
    };

    const pCount = Math.max(4, Math.round(fx.particleCount * scale));
    this.spawnBurst(px, py, item.primaryColor, Math.ceil(pCount * 0.45), fx.particleSpeed);
    this.spawnBurst(px, py - 4, item.secondaryColor, Math.ceil(pCount * 0.3), fx.particleSpeed * 0.85);
    this.spawnBurst(px, py - 8, item.glowColor, Math.ceil(pCount * 0.25), fx.particleSpeed * 1.15);

    const rings = this.vfxQuality === 'low' ? Math.min(1, fx.ringCount) : fx.ringCount;
    for (let i = 0; i < rings; i++) {
      const rMax = fx.ringMaxRadius * (0.55 + (i / Math.max(1, rings)) * 0.55);
      const col = i % 2 === 0 ? item.glowColor : item.secondaryColor;
      this.spawnShockwave(px, py, rMax, col, item.rarity >= 95 ? 3.2 : 2.1, 0.36 + i * 0.14);
    }

    const rarityStyle = getItemRarityStyle(item.rarity);
    this.addFloatingText(
      px,
      this.player.y - 20,
      `EQUIP: ${item.name}`,
      rarityStyle.textColor
    );
    if (fx.tier === 'legendary' || fx.tier === 'mythic') {
      this.addFloatingText(
        px,
        this.player.y - 34,
        fx.tier === 'mythic' ? '[MYTHIC EQUIP!]' : '[LEGENDARY EQUIP!]',
        '#FEF08A'
      );
    }
  }

  private spawnWeaponSlash(targetPxX: number, targetPxY: number): void {
    const hand = getWearable(this.equippedGear.hand);
    if (!hand || (hand.subtype !== 'weapon' && hand.subtype !== 'tool')) return;
    if (this.slashArcs.length > 10) {
      this.slashArcs.shift();
    }
    const px = this.player.x + this.player.w * 0.5;
    const py = this.player.y + this.player.h * 0.5;
    const angle = Math.atan2(targetPxY - py, targetPxX - px);
    this.slashArcs.push({
      x: px + Math.cos(angle) * 14,
      y: py + Math.sin(angle) * 14,
      facing: this.player.facing,
      angle,
      color: hand.glowColor,
      accent: hand.secondaryColor,
      radius: hand.rarity >= 95 ? 24 : hand.rarity >= 75 ? 20 : 16,
      life: 0.16,
      maxLife: 0.16,
    });
    if (hand.subtype === 'weapon') {
      if (hand.rarity >= 60) {
        soundEngine.play('slash');
      }
      const sparkCount = this.vfxQuality === 'low' ? 2 : this.vfxQuality === 'max' ? 8 : 5;
      this.spawnBurst(targetPxX, targetPxY, hand.glowColor, sparkCount, 130);
    }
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

  public getDisplayBoxAt(tx: number, ty: number): DisplayBoxData {
    const key = makeDisplayBoxKey(tx, ty);
    const found = this.displayBoxes.get(key);
    if (found) return { ...found };
    return {
      tileKey: key,
      tx,
      ty,
      ownerId: this.actorId,
      ownerName: this.player.displayName,
      itemBlockId: null,
      itemCount: 0,
      updatedAt: Date.now(),
    };
  }

  public setDisplayBoxItem(
    tx: number,
    ty: number,
    blockId: number,
    count: number,
    label?: string
  ): void {
    const key = makeDisplayBoxKey(tx, ty);
    const existing = this.getDisplayBoxAt(tx, ty);
    existing.itemBlockId = blockId;
    existing.itemCount = count;
    if (label !== undefined) existing.customLabel = label;
    existing.updatedAt = Date.now();
    this.displayBoxes.set(key, existing);
    this.spawnBurst((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE, '#FEF08A', 14, 130);
    this.world.dirty = true;
    this.callbacks.onWorldModified(this.world, 'display_box');
  }

  public takeDisplayBoxItem(tx: number, ty: number): { blockId: number; count: number } | null {
    const key = makeDisplayBoxKey(tx, ty);
    const existing = this.displayBoxes.get(key);
    if (!existing || !existing.itemBlockId) return null;
    const res = { blockId: existing.itemBlockId, count: existing.itemCount };
    existing.itemBlockId = null;
    existing.itemCount = 0;
    existing.updatedAt = Date.now();
    this.displayBoxes.set(key, existing);
    this.world.dirty = true;
    this.callbacks.onWorldModified(this.world, 'display_box');
    return res;
  }

  public getCollectorAt(tx: number, ty: number): CollectorMachineData {
    const key = makeCollectorKey(tx, ty);
    const existing = this.collectors.get(key);
    if (existing) return { ...existing };
    const fgId =
      tx >= 0 && tx < this.world.width && ty >= 0 && ty < this.world.height
        ? this.world.fg[ty * this.world.width + tx]
        : 146;
    const created = createDefaultCollector(
      tx,
      ty,
      getCollectorKind(fgId) ? fgId : 146,
      this.world.ownerId || this.actorId,
      this.world.ownerName || this.player.displayName
    );
    this.collectors.set(key, created);
    return { ...created };
  }

  public listWorldCollectors(kindFilter?: CollectorKind): CollectorMachineData[] {
    const out: CollectorMachineData[] = [];
    for (const machine of this.collectors.values()) {
      const idx = machine.ty * this.world.width + machine.tx;
      const fgAt = idx >= 0 && idx < this.world.fg.length ? this.world.fg[idx] : AIR_ID;
      if (!getCollectorKind(fgAt)) continue;
      if (kindFilter && machine.kind !== kindFilter) continue;
      out.push({ ...machine });
    }
    return out.sort((a, b) => a.ty - b.ty || a.tx - b.tx);
  }

  public depositCollectorItem(
    tx: number,
    ty: number,
    blockId: number,
    amount: number
  ): { ok: boolean; deposited: number; machine: CollectorMachineData; reason?: string } {
    const key = makeCollectorKey(tx, ty);
    const cur = this.getCollectorAt(tx, ty);
    const res = depositToCollector(cur, blockId, amount);
    if (res.ok) {
      this.collectors.set(key, res.machine);
      this.spawnBurst((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE, '#34D399', 12, 120);
      this.pushHud(true);
    }
    return { ...res, machine: { ...res.machine } };
  }

  public withdrawCollectorItem(
    tx: number,
    ty: number,
    requestedAmount: number
  ): { taken: number; blockId: number | null; machine: CollectorMachineData } {
    const key = makeCollectorKey(tx, ty);
    const cur = this.getCollectorAt(tx, ty);
    const res = withdrawFromCollector(cur, requestedAmount);
    if (res.taken > 0) {
      this.collectors.set(key, res.machine);
      this.spawnBurst((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE, '#FDE047', 10, 110);
      this.pushHud(true);
    }
    return { ...res, machine: { ...res.machine } };
  }

  public clearCollectorItemFilter(
    tx: number,
    ty: number
  ): { ok: boolean; machine: CollectorMachineData; reason?: string } {
    const key = makeCollectorKey(tx, ty);
    const cur = this.getCollectorAt(tx, ty);
    const res = clearCollectorFilter(cur);
    if (res.ok) {
      this.collectors.set(key, res.machine);
      this.pushHud(true);
    }
    return { ...res, machine: { ...res.machine } };
  }

  public updateCollectorSettings(
    tx: number,
    ty: number,
    patch: Partial<Pick<CollectorMachineData, 'active' | 'autoLockFirst' | 'allowPublicRemote'>>
  ): CollectorMachineData {
    const key = makeCollectorKey(tx, ty);
    const cur = this.getCollectorAt(tx, ty);
    const next: CollectorMachineData = {
      ...cur,
      ...patch,
      updatedAt: Date.now(),
    };
    this.collectors.set(key, next);
    this.pushHud(true);
    return { ...next };
  }

  public setActiveMagplantRemote(tileKey: string | null): void {
    if (!tileKey) {
      this.activeRemoteTileKey = null;
      this.pushHud(true);
      return;
    }
    const found = this.collectors.get(tileKey);
    if (!found || found.kind !== 'magplant') {
      this.activeRemoteTileKey = null;
      this.pushHud(true);
      return;
    }
    this.activeRemoteTileKey = tileKey;
    const cx = (found.tx + 0.5) * TILE_SIZE;
    const cy = (found.ty + 0.5) * TILE_SIZE;
    this.spawnShockwave(cx, cy, 42, '#38BDF8', 2.4, 0.45);
    this.addFloatingText(cx, found.ty * TILE_SIZE - 12, 'REMOTE LINKED!', '#7CE2F7');
    this.pushHud(true);
  }

  public getActiveMagplantRemote(): CollectorMachineData | null {
    if (!this.activeRemoteTileKey) return null;
    const machine = this.collectors.get(this.activeRemoteTileKey);
    if (!machine || machine.kind !== 'magplant') return null;
    const idx = machine.ty * this.world.width + machine.tx;
    if (idx < 0 || idx >= this.world.fg.length || getCollectorKind(this.world.fg[idx]) !== 'magplant') {
      return null;
    }
    return { ...machine };
  }

  public getActiveFishing(): ActiveFishingState | null {
    return this.activeFishing;
  }

  public castFishing(tx: number, ty: number): void {
    if (this.isDead) return;
    const { fish } = rollFishCatch(this.gearBonuses.fishingLuck);
    const now = this.elapsedTime;
    const wait = 1.5 + Math.random() * 2.1;
    const biteWindow = fish.rarity >= 90 ? 2.1 : fish.rarity >= 60 ? 2.4 : 2.8;
    this.activeFishing = {
      tileX: tx,
      tileY: ty,
      castTime: now,
      strikeTime: now + wait,
      expiryTime: now + wait + biteWindow,
      state: 'waiting',
      fish,
    };
    this.fishingRippleAccum = 0;
    this.player.punchTimer = 0.16;
    const bx = (tx + 0.5) * TILE_SIZE;
    const by = (ty + 0.35) * TILE_SIZE;
    soundEngine.play('splash');
    this.spawnBurst(bx, by, '#67E8F9', 10, 95);
    this.spawnShockwave(bx, by, 26, '#7DD3FC', 1.6, 0.55);
    this.addFloatingText(bx, ty * TILE_SIZE - 12, 'Umpan dilempar...', '#7DD3FC');
    this.pushHud(true);
  }

  private spawnLightningBolt(
    targetX: number,
    targetY: number,
    color: string,
    core: string,
    delay: number = 0,
    width: number = 3.2
  ): void {
    const startX = targetX + (Math.random() - 0.5) * 44;
    const startY = targetY - 260 - Math.random() * 70;
    const segments = 10;
    const points: Array<{ x: number; y: number }> = [];
    const branches: Array<Array<{ x: number; y: number }>> = [];
    for (let s = 0; s <= segments; s++) {
      const t = s / segments;
      const jitter = s === 0 || s === segments ? 0 : (Math.random() - 0.5) * 28;
      const px = startX + (targetX - startX) * t + jitter;
      const py = startY + (targetY - startY) * t;
      points.push({ x: px, y: py });
      if (s >= 2 && s <= segments - 2 && Math.random() < 0.45) {
        const dir = Math.random() < 0.5 ? -1 : 1;
        const bPts: Array<{ x: number; y: number }> = [{ x: px, y: py }];
        let bx = px;
        let by = py;
        for (let b = 0; b < 3; b++) {
          bx += dir * (8 + Math.random() * 14);
          by += 12 + Math.random() * 16;
          bPts.push({ x: bx, y: by });
        }
        branches.push(bPts);
      }
    }
    this.lightningBolts.push({
      points,
      branches,
      color,
      core,
      width,
      life: 0.34,
      maxLife: 0.34,
      delay,
      playedSfx: delay <= 0.001,
    });
  }

  private resolveAuraPalette(tier: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic'): {
    primary: string;
    secondary: string;
    glow: string;
  } {
    switch (tier) {
      case 'mythic':
        return { primary: '#EC4899', secondary: '#38BDF8', glow: '#FDE047' };
      case 'legendary':
        return { primary: '#F59E0B', secondary: '#FDE047', glow: '#FEF08A' };
      case 'epic':
        return { primary: '#A855F7', secondary: '#E879F9', glow: '#DDD6FE' };
      case 'rare':
        return { primary: '#0EA5E9', secondary: '#38BDF8', glow: '#BAE6FD' };
      case 'uncommon':
        return { primary: '#22C55E', secondary: '#4ADE80', glow: '#BBF7D0' };
      default:
        return { primary: '#67E8F9', secondary: '#BAE6FD', glow: '#E0F2FE' };
    }
  }

  public strikeFishing(): void {
    if (!this.activeFishing || this.isDead) return;
    const bx = (this.activeFishing.tileX + 0.5) * TILE_SIZE;
    const by = (this.activeFishing.tileY + 0.32) * TILE_SIZE;

    if (this.activeFishing.state === 'bite') {
      const fish = this.activeFishing.fish;
      const weight = Number(
        (fish.weightMin + Math.random() * (fish.weightMax - fish.weightMin)).toFixed(1)
      );
      const fx = getFishCatchEffect(fish.rarity);
      const rarityStyle = getItemRarityStyle(fish.rarity);
      const auraPal = this.resolveAuraPalette(fx.tier);
      const px = this.player.x + this.player.w * 0.5;
      const py = this.player.y + this.player.h * 0.4;

      this.player.punchTimer = 0.24;
      soundEngine.play('splash');
      soundEngine.play(fx.soundName);
      if (fx.lightningBolts >= 1) {
        soundEngine.play('thunder');
      }

      // Rarity-scaled dramatic hitstop, camera shake & screen flash
      const vfxScale = this.getVfxScale();
      if (fx.hitstop > 0) {
        this.hitstopTimer = Math.max(this.hitstopTimer, fx.hitstop);
      }
      this.trauma = Math.min(1, this.trauma + fx.trauma * (this.vfxQuality === 'low' ? 0.45 : 1));
      this.triggerScreenFlash(fx.flashColor, fx.flashAlpha * Math.min(1.25, vfxScale), fx.flashDecay);

      // 1. Erupting frothy pixel Water Geyser at fishing tile!
      const geyserH =
        fx.tier === 'mythic'
          ? 124
          : fx.tier === 'legendary'
          ? 102
          : fx.tier === 'epic'
          ? 78
          : fx.tier === 'rare'
          ? 58
          : 38;
      this.waterGeysers.push({
        x: bx,
        y: by + 6,
        height: 6,
        maxHeight: geyserH,
        width: fx.tier === 'mythic' ? 28 : fx.tier === 'legendary' ? 24 : 18,
        color: fx.tier === 'mythic' ? '#38BDF8' : fx.tier === 'legendary' ? '#7DD3FC' : '#38BDF8',
        foamColor: fx.tier === 'mythic' || fx.tier === 'legendary' ? '#FEF08A' : '#E0F2FE',
        life: fx.tier === 'mythic' ? 1.05 : fx.tier === 'legendary' ? 0.9 : 0.62,
        maxLife: fx.tier === 'mythic' ? 1.05 : fx.tier === 'legendary' ? 0.9 : 0.62,
      });

      // 2. Physical Leaping Pixel Fish launching out of water to showcase apex, then absorbing into player!
      const midX = bx + (px - bx) * 0.42;
      const apexY = Math.min(by, this.player.y) - 42 - fx.fishScale * 8;
      const facingDir: 1 | -1 = px >= bx ? 1 : -1;
      this.leapingFishes.push({
        fishId: fish.id,
        name: fish.name,
        rarity: fish.rarity,
        tier: fx.tier,
        color: auraPal.primary,
        glow: auraPal.glow,
        startX: bx,
        startY: by + 4,
        apexX: midX,
        apexY,
        targetScale: fx.fishScale,
        elapsed: 0,
        launchDur: fx.tier === 'mythic' ? 0.44 : fx.tier === 'legendary' ? 0.4 : 0.34,
        hoverDur: fx.hoverDurationSec,
        absorbDur: 0.3,
        facing: facingDir,
        label: `[R${fish.rarity}] ${fish.name} (${weight} lb)`,
        absorbed: false,
        dropletAccum: 0,
      });

      // 3. Staggered Forked Sky Lightning Bolts crashing into water & player!
      const boltCount =
        this.vfxQuality === 'low'
          ? Math.min(2, fx.lightningBolts)
          : this.vfxQuality === 'max'
          ? fx.lightningBolts + (fx.lightningBolts >= 4 ? 2 : 0)
          : fx.lightningBolts;
      for (let i = 0; i < boltCount; i++) {
        const hitPlayer = i % 2 === 1;
        const txTarget = (hitPlayer ? px : bx) + (Math.random() - 0.5) * 28;
        const tyTarget = hitPlayer ? this.player.y + this.player.h : by + 4;
        const bCol =
          fx.tier === 'mythic'
            ? i % 3 === 0
              ? '#EC4899'
              : i % 3 === 1
              ? '#38BDF8'
              : '#FDE047'
            : i % 2 === 0
            ? auraPal.glow
            : auraPal.primary;
        this.spawnLightningBolt(
          txTarget,
          tyTarget,
          bCol,
          '#FFFFFF',
          i * 0.14,
          fx.tier === 'mythic' ? 4.2 : fx.tier === 'legendary' ? 3.6 : 2.8
        );
      }

      // 4. Dahsyat Lingering "Aura Farming" State around player!
      const tierRank: Record<string, number> = {
        common: 0,
        uncommon: 1,
        rare: 2,
        epic: 3,
        legendary: 4,
        mythic: 5,
      };
      const peakDur =
        fx.tier === 'mythic'
          ? 2.85
          : fx.tier === 'legendary'
          ? 2.35
          : fx.tier === 'epic'
          ? 1.7
          : fx.tier === 'rare'
          ? 1.2
          : 0.75;
      if (
        fx.auraDurationSec > 0 &&
        (!this.auraFarming ||
          tierRank[fx.tier] >= tierRank[this.auraFarming.tier] ||
          this.auraFarming.life < 1.5)
      ) {
        this.auraFarming = {
          tier: fx.tier,
          primary: auraPal.primary,
          secondary: auraPal.secondary,
          glow: auraPal.glow,
          life: fx.auraDurationSec,
          maxLife: fx.auraDurationSec,
          peakLife: peakDur,
          maxPeakLife: peakDur,
          vignetteMax: fx.vignetteAlpha,
          pulseAccum: 0,
          sparkAccum: 0,
          afterimageAccum: 0,
        };
      }

      // Multi-color particle fountain burst scaled by fish rarity tier & VFX quality
      const colors = fx.particleColors;
      const scaledTotal = Math.max(6, Math.round(fx.particleCount * vfxScale));
      const perColor = Math.max(2, Math.ceil(scaledTotal / colors.length));
      for (const col of colors) {
        this.spawnBurst(bx, by, col, perColor, fx.particleSpeed);
      }
      // Extra celebration burst around the player for Epic / Legendary / Mythic!
      if (fx.tier === 'epic' || fx.tier === 'legendary' || fx.tier === 'mythic') {
        this.spawnBurst(
          px,
          py,
          auraPal.primary,
          Math.max(8, Math.round((fx.tier === 'mythic' ? 34 : 20) * vfxScale)),
          fx.particleSpeed * 0.78
        );
        this.spawnBurst(
          px,
          py,
          auraPal.glow,
          Math.max(6, Math.round((fx.tier === 'mythic' ? 24 : 14) * vfxScale)),
          fx.particleSpeed * 0.95
        );
        this.spawnShockwave(px, py + 6, fx.ringMaxRadius * 0.95, auraPal.glow, 3.2, 0.72);
      }

      // Expanding staggered shockwave rings
      const rings = this.vfxQuality === 'low' ? Math.min(2, fx.ringCount) : fx.ringCount;
      for (let i = 0; i < rings; i++) {
        const ringMax = fx.ringMaxRadius * (0.55 + (i / Math.max(1, rings)) * 0.55);
        const col = i % 2 === 0 ? fx.ringColor : '#FEF08A';
        const dur = 0.42 + i * 0.16 + (fx.tier === 'mythic' ? 0.22 : 0);
        this.spawnShockwave(bx, by, ringMax, col, fx.tier === 'mythic' ? 3.4 : 2.2, dur);
      }

      const finalGems = Math.round(fish.gemsReward * (1 + this.gearBonuses.gemBonusPct));

      const bonusDef = fish.bonusBlockId ? getBlock(fish.bonusBlockId) : null;
      const bonusLabel = bonusDef
        ? ` +${fish.bonusBlockCount ?? 1}x ${bonusDef.name}`
        : '';

      this.addFloatingText(
        bx,
        this.activeFishing.tileY * TILE_SIZE - 18,
        `${fish.name} (${weight} lb) +${finalGems} Gems${bonusLabel}`,
        rarityStyle.textColor
      );
      if (fx.tier === 'legendary' || fx.tier === 'mythic') {
        this.addFloatingText(
          px,
          this.player.y - 26,
          fx.tier === 'mythic' ? 'AURA FARMING: MYTHIC!!' : 'AURA FARMING: LEGENDARY!',
          fx.tier === 'mythic' ? '#FDE047' : '#FEF08A'
        );
      }

      // Non-global catches log locally; Legendary & Mythic are pushed directly to [GLOBAL] chat in App.tsx!
      if (!fx.globalAnnounce) {
        this.callbacks.onSystemMessage(
          `[${rarityStyle.label.toUpperCase()}] ${this.player.displayName} memancing ${fish.name} (${weight} lb)! +${finalGems} Gems${bonusLabel}`,
          'success'
        );
      }
      this.callbacks.onGainGems(finalGems);
      if (fish.bonusBlockId) {
        this.callbacks.onGainBlock(fish.bonusBlockId, fish.bonusBlockCount ?? 1);
      }
      this.callbacks.onFishCatch?.({
        id: this.nextFishCatchId++,
        fishId: fish.id,
        name: fish.name,
        rarity: fish.rarity,
        tier: fx.tier,
        headline: fx.headline,
        weight,
        gemsReward: finalGems,
        bonusBlockId: fish.bonusBlockId,
        bonusBlockCount: fish.bonusBlockCount,
        description: fish.description,
        durationMs: fx.bannerDurationMs,
        dramaticRays: fx.dramaticRays,
        worldName: this.world.name,
        globalAnnounce: fx.globalAnnounce,
      });
      this.activeFishing = null;
      this.pushHud(true);
    } else if (this.activeFishing.state === 'waiting') {
      this.addFloatingText(bx, this.activeFishing.tileY * TILE_SIZE - 12, 'Terlalu cepat! Ikan kabur.', '#FCA5A5');
      soundEngine.play('error');
      this.activeFishing = null;
      this.pushHud(true);
    }
  }

  public cancelFishing(): void {
    if (!this.activeFishing) return;
    this.activeFishing = null;
    this.pushHud(true);
  }

  private triggerScreenFlash(color: string, alpha: number, decay: number = 1.4): void {
    if (alpha >= this.screenFlash.alpha) {
      this.screenFlash.color = color;
      this.screenFlash.alpha = Math.min(0.82, alpha);
      this.screenFlash.decay = decay;
    }
  }

  private spawnShockwave(
    x: number,
    y: number,
    maxR: number,
    color: string,
    lineWidth: number = 2,
    duration: number = 0.5
  ): void {
    if (this.shockwaves.length > 24) {
      this.shockwaves.shift();
    }
    this.shockwaves.push({
      x,
      y,
      r: 4,
      maxR,
      color,
      lineWidth,
      life: duration,
      maxLife: duration,
    });
  }

  public damagePlayer(amount: number, cause: string = 'Bahaya World'): void {
    if (this.isDead || this.modFlags.ghost || this.respawnShieldTimer > 0 || this.hazardCooldown > 0) {
      return;
    }
    const dmg = Math.max(1, Math.round(amount));
    this.hp = Math.max(0, this.hp - dmg);
    this.hazardCooldown = 0.55;
    this.hpRegenDelay = 5.0;
    this.player.hurtTimer = 0.45;
    const cx = this.player.x + this.player.w * 0.5;
    const cy = this.player.y + this.player.h * 0.5;
    this.triggerScreenFlash('#EF4444', 0.24, 1.5);
    this.addFloatingText(cx, this.player.y - 10, `-${dmg} HP`, '#FCA5A5');

    if (this.hp <= 0) {
      this.killPlayer(cause);
      return;
    }
    soundEngine.play('hurt');
    this.trauma = Math.min(1, this.trauma + 0.34);
    this.spawnBurst(cx, cy, '#F97316', 12, 165);
    this.pushHud(true);
  }

  public killPlayer(cause: string = 'Tewas'): void {
    if (this.isDead) return;
    this.hp = 0;
    this.isDead = true;
    this.respawnTimer = 1.9;
    this.lastRespawnTenths = Math.ceil(this.respawnTimer * 10);
    this.deathCause = cause;
    this.activeFishing = null;
    this.player.vx = 0;
    this.player.vy = 0;
    this.clearInputs();

    const cx = this.player.x + this.player.w * 0.5;
    const cy = this.player.y + this.player.h * 0.5;
    soundEngine.play('death');
    this.hitstopTimer = 0.065;
    this.trauma = Math.min(1, this.trauma + 0.78);
    this.triggerScreenFlash('#DC2626', 0.58, 0.75);
    this.spawnBurst(cx, cy, '#EF4444', 28, 240);
    this.spawnBurst(cx, cy, '#F97316', 18, 200);
    this.spawnBurst(cx, cy, '#FEF08A', 12, 170);
    this.spawnBurst(cx, cy, '#FFFFFF', 10, 120);
    this.spawnShockwave(cx, cy, 86, '#EF4444', 3, 0.6);
    this.spawnShockwave(cx, cy, 56, '#FCA5A5', 2, 0.42);
    this.addFloatingText(cx, this.player.y - 14, `[MATI] ${cause}!`, '#FECACA');
    this.callbacks.onSystemMessage(
      `[MATI] ${this.player.displayName} mati (${cause})! Respawn di Main Door...`,
      'warning'
    );
    this.pushHud(true);
  }

  private detectHazardCause(): { damage: number; cause: string } {
    const minTx = Math.max(0, Math.floor((this.player.x - 2) / TILE_SIZE));
    const maxTx = Math.min(this.world.width - 1, Math.floor((this.player.x + this.player.w + 2) / TILE_SIZE));
    const minTy = Math.max(0, Math.floor((this.player.y - 2) / TILE_SIZE));
    const maxTy = Math.min(this.world.height - 1, Math.floor((this.player.y + this.player.h + 2) / TILE_SIZE));
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        const fg = this.world.fg[ty * this.world.width + tx];
        if (!fg) continue;
        const def = getBlock(fg);
        if (def?.collision === 'hazard') {
          if (fg === 116 || def.code.includes('spike')) {
            return { damage: 50, cause: `Tertusuk ${def.name}` };
          }
          if (fg === 34 || def.code.includes('lava')) {
            return { damage: 35, cause: 'Terbakar Lava' };
          }
          return { damage: 35, cause: `Terkena ${def.name}` };
        }
      }
    }
    return { damage: 35, cause: 'Terbakar Lava' };
  }

  private updateFishing(dt: number): void {
    const f = this.activeFishing;
    if (!f) return;

    const pCx = this.player.x + this.player.w * 0.5;
    const pCy = this.player.y + this.player.h * 0.5;
    const bx = (f.tileX + 0.5) * TILE_SIZE;
    const by = (f.tileY + 0.35) * TILE_SIZE;

    // Cancel if player walks too far away from bobber
    if (Math.hypot(pCx - bx, pCy - by) > TILE_SIZE * 6.8) {
      this.addFloatingText(bx, f.tileY * TILE_SIZE - 12, 'Tali pancing putus!', '#FCA5A5');
      this.activeFishing = null;
      this.pushHud(true);
      return;
    }

    // Cancel if water tile was removed
    const idx = f.tileY * this.world.width + f.tileX;
    const fgId = this.world.fg[idx];
    const bgId = this.world.bg[idx];
    if (fgId !== 36 && bgId !== 36 && getBlock(fgId)?.collision !== 'water') {
      this.activeFishing = null;
      this.pushHud(true);
      return;
    }

    const now = this.elapsedTime;
    this.fishingRippleAccum += dt;

    if (f.state === 'waiting') {
      if (this.fishingRippleAccum >= 1.05) {
        this.fishingRippleAccum = 0;
        this.spawnShockwave(bx, by, 18, 'rgba(186, 230, 253, 0.85)', 1.2, 0.7);
      }
      if (now >= f.strikeTime) {
        f.state = 'bite';
        this.fishingRippleAccum = 0;
        soundEngine.play('fish_bite');
        soundEngine.play('splash');
        const isHighTier = f.fish.rarity >= 75;
        this.trauma = Math.min(1, this.trauma + (isHighTier ? 0.24 : 0.12));
        this.spawnBurst(bx, by, isHighTier ? '#FDE047' : '#BAE6FD', isHighTier ? 16 : 10, 140);
        this.spawnShockwave(bx, by, isHighTier ? 46 : 30, isHighTier ? '#FDE047' : '#38BDF8', 2.2, 0.5);
        this.addFloatingText(
          bx,
          f.tileY * TILE_SIZE - 16,
          isHighTier ? '!! TARIKAN BESAR !!' : '! TARIK SEKARANG !',
          isHighTier ? '#FDE047' : '#67E8F9'
        );
        this.pushHud(true);
      }
    } else if (f.state === 'bite') {
      if (this.fishingRippleAccum >= 0.28) {
        this.fishingRippleAccum = 0;
        const isHighTier = f.fish.rarity >= 75;
        this.spawnShockwave(bx, by, isHighTier ? 34 : 24, isHighTier ? '#FDE047' : '#7DD3FC', 1.6, 0.38);
      }
      if (now >= f.expiryTime) {
        soundEngine.play('error');
        this.addFloatingText(bx, f.tileY * TILE_SIZE - 12, 'Telat! Ikan lepas...', '#FCA5A5');
        this.activeFishing = null;
        this.pushHud(true);
      }
    }
  }

  private updateShockwaves(dt: number): void {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const progress = 1 - sw.life / sw.maxLife;
      const eased = 1 - Math.pow(1 - progress, 2.5);
      sw.r = 4 + (sw.maxR - 4) * eased;
    }
    if (this.screenFlash.alpha > 0) {
      this.screenFlash.alpha = Math.max(0, this.screenFlash.alpha - dt * this.screenFlash.decay);
    }
    if (this.equipBeam) {
      this.equipBeam.life -= dt;
      if (this.equipBeam.life <= 0) {
        this.equipBeam = null;
      }
    }
    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      this.slashArcs[i].life -= dt;
      if (this.slashArcs[i].life <= 0) {
        this.slashArcs.splice(i, 1);
      }
    }

    // Animate erupting Water Geysers
    for (let i = this.waterGeysers.length - 1; i >= 0; i--) {
      const g = this.waterGeysers[i];
      g.life -= dt;
      if (g.life <= 0) {
        this.waterGeysers.splice(i, 1);
        continue;
      }
      const prog = 1 - g.life / g.maxLife;
      const arch = prog < 0.28 ? prog / 0.28 : 1 - (prog - 0.28) / 0.72;
      g.height = Math.max(4, g.maxHeight * Math.sin(Math.min(1, Math.max(0, arch)) * Math.PI * 0.5));
    }

    // Animate staggered Forked Sky Lightning Bolts
    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      const b = this.lightningBolts[i];
      if (b.delay > 0) {
        b.delay -= dt;
        if (b.delay <= 0 && !b.playedSfx) {
          b.playedSfx = true;
          soundEngine.play('thunder');
          this.trauma = Math.min(1, this.trauma + (this.vfxQuality === 'low' ? 0.08 : 0.2));
          const tip = b.points[b.points.length - 1];
          if (tip) {
            this.spawnBurst(tip.x, tip.y, b.color, this.vfxQuality === 'low' ? 3 : 8, 175);
            this.spawnShockwave(tip.x, tip.y, 44, b.color, 2.2, 0.36);
          }
        }
        continue;
      }
      b.life -= dt;
      if (b.life <= 0) {
        this.lightningBolts.splice(i, 1);
      }
    }

    // Animate Physical Leaping Pixel Fishes (launch -> apex showcase hover -> absorb into player)
    const pCx = this.player.x + this.player.w * 0.5;
    const pCy = this.player.y + this.player.h * 0.4;
    for (let i = this.leapingFishes.length - 1; i >= 0; i--) {
      const lf = this.leapingFishes[i];
      lf.elapsed += dt;
      lf.dropletAccum += dt;
      const totalDur = lf.launchDur + lf.hoverDur + lf.absorbDur;
      if (lf.elapsed < lf.launchDur) {
        const t = lf.elapsed / lf.launchDur;
        const fxX = lf.startX + (lf.apexX - lf.startX) * t;
        const fxY = lf.startY + (lf.apexY - lf.startY) * (1 - Math.pow(1 - t, 2.6)) - Math.sin(t * Math.PI) * 18;
        if (lf.dropletAccum >= 0.045) {
          lf.dropletAccum = 0;
          this.spawnBurst(fxX, fxY + 4, '#BAE6FD', 2, 70);
          if (lf.tier === 'legendary' || lf.tier === 'mythic') {
            this.spawnBurst(fxX, fxY, lf.glow, 2, 95);
          }
        }
      } else if (lf.elapsed < lf.launchDur + lf.hoverDur) {
        if (lf.dropletAccum >= (lf.tier === 'mythic' ? 0.08 : 0.14)) {
          lf.dropletAccum = 0;
          const ang = Math.random() * Math.PI * 2;
          const rad = 12 * lf.targetScale;
          const sx = lf.apexX + Math.cos(ang) * rad;
          const sy = lf.apexY + Math.sin(ang) * rad * 0.65;
          this.spawnBurst(sx, sy, Math.random() < 0.5 ? lf.glow : lf.color, 1, 55);
        }
      } else if (lf.elapsed >= totalDur) {
        if (!lf.absorbed) {
          lf.absorbed = true;
          this.spawnBurst(pCx, pCy, lf.glow, this.vfxQuality === 'low' ? 4 : 12, 140);
          this.spawnBurst(pCx, pCy, lf.color, this.vfxQuality === 'low' ? 3 : 8, 110);
          this.spawnShockwave(pCx, pCy, 36 + lf.targetScale * 10, lf.glow, 2.2, 0.36);
        }
        this.leapingFishes.splice(i, 1);
      }
    }

    // Animate Dahsyat Lingering Aura Farming state around player
    if (this.auraFarming) {
      const a = this.auraFarming;
      a.life -= dt;
      if (a.peakLife > 0) a.peakLife = Math.max(0, a.peakLife - dt);
      if (a.life <= 0 || this.isDead) {
        this.auraFarming = null;
      } else {
        a.sparkAccum += dt;
        a.pulseAccum += dt;
        a.afterimageAccum += dt;
        const isHigh = a.tier === 'legendary' || a.tier === 'mythic';
        const isEpicPlus = isHigh || a.tier === 'epic';
        const sparkInterval = this.vfxQuality === 'low' ? 0.16 : isHigh ? 0.055 : 0.1;
        if (a.sparkAccum >= sparkInterval) {
          a.sparkAccum = 0;
          const ox = pCx + (Math.random() - 0.5) * (isHigh ? 34 : 22);
          const oy = this.player.y + this.player.h - Math.random() * 14;
          const col =
            a.tier === 'mythic'
              ? Math.random() < 0.34
                ? '#EC4899'
                : Math.random() < 0.5
                ? '#38BDF8'
                : '#FDE047'
              : Math.random() < 0.5
              ? a.glow
              : a.primary;
          this.spawnParticleRaw(
            ox,
            oy,
            (Math.random() - 0.5) * 24,
            -(48 + Math.random() * (isHigh ? 95 : 52)),
            isHigh ? 2.8 : 2.1,
            col,
            0.42 + Math.random() * 0.35,
            -25
          );
        }
        if (isHigh && a.pulseAccum >= (a.peakLife > 0 ? 0.42 : 1.05)) {
          a.pulseAccum = 0;
          const rMax = a.peakLife > 0 ? 64 : 42;
          this.spawnShockwave(pCx, this.player.y + this.player.h - 10, rMax, a.glow, 1.8, 0.45);
        }
        // Leave fading heroic ghost afterimages while moving during lingering Aura Farming!
        const speed = Math.hypot(this.player.vx, this.player.vy);
        if (isEpicPlus && speed > 36 && a.afterimageAccum >= 0.075) {
          a.afterimageAccum = 0;
          if (this.afterimages.length > 12) this.afterimages.shift();
          this.afterimages.push({
            x: this.player.x,
            y: this.player.y,
            facing: this.player.facing,
            color: a.primary,
            secondary: a.secondary,
            life: 0.28,
            maxLife: 0.28,
          });
        }
      }
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) {
        this.afterimages.splice(i, 1);
      }
    }
  }

  private spawnParticleRaw(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    color: string,
    maxLife: number,
    gravity: number
  ): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = vx;
        p.vy = vy;
        p.size = size;
        p.color = color;
        p.life = maxLife;
        p.maxLife = maxLife;
        p.gravity = gravity;
        return;
      }
    }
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
    if (mode !== 'rod' && this.activeFishing) {
      this.cancelFishing();
    }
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
    this.hp = this.maxHp;
    this.isDead = false;
    this.respawnTimer = 0;
    this.deathCause = '';
    this.player.hurtTimer = 0;
    this.spawnBurst(this.player.x + 11, this.player.y + 10, '#34D399', 14, 120);
    this.addFloatingText(this.player.x + 11, this.player.y - 12, 'FULL HP!', '#6EE7B7');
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
      this.remotePlayers.clear();
      this.displayBoxes.clear();
      this.collectors.clear();
      this.activeRemoteTileKey = null;
      this.activeFishing = null;
      this.shockwaves = [];
      this.leapingFishes = [];
      this.waterGeysers = [];
      this.lightningBolts = [];
      this.auraFarming = null;
      this.afterimages = [];
      this.signs =
        world.name === 'START'
          ? { '29,17': 'GrowVault V10.5 · Mancing [R] · Display Box [E] · NPC Chat!' }
          : world.name === 'BUYWL'
          ? { '14,17': 'Vending WL/DL · Tukar 100 WL -> /dl' }
          : {};
      this.respawnPlayer();
    }
    this.scanWorldEntities(!preservePosition);
    if (!preservePosition) {
      this.npcs = createWorldNpcs(world.name, world.width, world);
    }
    this.ensurePlayerUnstuck();
    this.initWorldCache();
    this.refreshStorageMetrics();
    this.pushHud(true);
  }

  public updateWorldTilesExternal(world: WorldData): void {
    this.world = world;
    this.scanWorldEntities(false);
    this.ensurePlayerUnstuck();
    this.initWorldCache();
    this.refreshStorageMetrics();
    this.pushHud(true);
  }

  private ensurePlayerUnstuck(): void {
    if (!isPlayerTrappedInSolid(this.player, this.world, (tx, ty) => this.isLockedDoorTile(tx, ty))) {
      return;
    }
    const clear = findClearSpawnTile(this.world, (tx, ty) => this.isLockedDoorTile(tx, ty));
    this.player.x = clear.tx * TILE_SIZE + (TILE_SIZE - this.player.w) * 0.5;
    this.player.y = clear.ty * TILE_SIZE + (TILE_SIZE - this.player.h) - 1;
    this.player.vx = 0;
    this.player.vy = 0;
  }

  public respawnPlayer(playSfx: boolean = false): void {
    this.player.x = this.world.spawnX * TILE_SIZE + (TILE_SIZE - this.player.w) * 0.5;
    this.player.y = this.world.spawnY * TILE_SIZE + (TILE_SIZE - this.player.h) - 1;
    this.ensurePlayerUnstuck();
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.hurtTimer = 0;
    this.hp = this.maxHp;
    this.isDead = false;
    this.respawnTimer = 0;
    this.deathCause = '';
    this.respawnShieldTimer = 2.0;
    this.hazardCooldown = 0;
    this.activeFishing = null;
    this.snapCameraToPlayer();
    const cx = this.player.x + this.player.w * 0.5;
    const cy = this.player.y + this.player.h * 0.5;
    this.spawnBurst(cx, cy, '#67E8F9', 18, 150);
    this.spawnShockwave(cx, cy, 48, '#38BDF8', 2.2, 0.48);
    if (playSfx) {
      soundEngine.play('respawn');
      this.triggerScreenFlash('#67E8F9', 0.22, 1.4);
      this.addFloatingText(cx, this.player.y - 12, 'Respawn!', '#7DD3FC');
    }
    this.pushHud(true);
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
    if (this.isDead) return;
    if (this.activeFishing?.state === 'bite') {
      this.strikeFishing();
      this.actionCooldown = 0.28;
      return;
    }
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

  private resolveNormalizedMoveCode(e: KeyboardEvent): string {
    const key = (e.key || '').toLowerCase();
    if (e.code === 'ArrowLeft' || key === 'arrowleft') return 'ArrowLeft';
    if (e.code === 'ArrowRight' || key === 'arrowright') return 'ArrowRight';
    if (e.code === 'ArrowUp' || key === 'arrowup') return 'ArrowUp';
    if (e.code === 'ArrowDown' || key === 'arrowdown') return 'ArrowDown';
    if (e.code === 'Space' || key === ' ' || key === 'spacebar') return 'Space';
    if (e.code === 'KeyA' || key === 'a') return 'KeyA';
    if (e.code === 'KeyD' || key === 'd') return 'KeyD';
    if (e.code === 'KeyW' || key === 'w') return 'KeyW';
    if (e.code === 'KeyS' || key === 's') return 'KeyS';
    return e.code || e.key;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (this.phase !== 'playing' || this.inputBlockedByUi) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const norm = this.resolveNormalizedMoveCode(e);
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(norm)) {
      e.preventDefault();
    }
    if (!e.repeat && (norm === 'Space' || norm === 'KeyW' || norm === 'ArrowUp')) {
      this.jumpQueued = true;
    }
    this.keysHeld.add(norm);
    if (e.code) this.keysHeld.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    const norm = this.resolveNormalizedMoveCode(e);
    this.keysHeld.delete(norm);
    if (e.code) this.keysHeld.delete(e.code);
    // Also clear matching letter alias in case Shift state changed between keydown and keyup
    if (norm === 'KeyA') this.keysHeld.delete('KeyA');
    if (norm === 'KeyD') this.keysHeld.delete('KeyD');
    if (norm === 'KeyW') this.keysHeld.delete('KeyW');
    if (norm === 'KeyS') this.keysHeld.delete('KeyS');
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
    const { wx, wy } = this.screenToWorld(this.pointerClientX, this.pointerClientY);
    for (const npc of this.npcs) {
      if (wx >= npc.x - 12 && wx <= npc.x + npc.w + 12 && wy >= npc.y - 12 && wy <= npc.y + npc.h + 12) {
        this.callbacks.onInteractNpc?.(npc);
        soundEngine.play('command');
        return;
      }
    }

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

    if (this.isDead) return;

    // Fishing Rod interaction with water tiles (works when toolMode === 'rod' OR an equipped Rod clicks Water in fist mode!)
    const isTargetWater = fgId === 36 || bgId === 36 || getBlock(fgId)?.collision === 'water';
    const rodActiveForClick =
      !forcePunch &&
      (this.toolMode === 'rod' ||
        Boolean(this.activeFishing) ||
        (this.isRodEquipped() && this.toolMode === 'fist' && isTargetWater));

    if (rodActiveForClick) {
      if (this.activeFishing) {
        if (this.activeFishing.state === 'bite') {
          this.strikeFishing();
          this.actionCooldown = 0.28;
          return;
        }
        if (isInitialClick) {
          this.strikeFishing();
        }
        this.actionCooldown = 0.28;
        return;
      }
      if (!isTargetWater) {
        if (isInitialClick) {
          soundEngine.play('error');
          this.addFloatingText(targetPxX, targetPxY - 14, 'Arahkan ke Air (#36) untuk memancing!', '#FCA5A5');
        }
        this.actionCooldown = 0.24;
        return;
      }
      if (isInitialClick) {
        this.castFishing(tx, ty);
      }
      this.actionCooldown = 0.28;
      return;
    }

    // V2.02 Interactive fun feedback when punching Dice (#150), Roulette (#151), or Piano Note (#152)
    if (isInitialClick && (forcePunch || this.toolMode === 'fist')) {
      if (fgId === 150) {
        const roll = Math.floor(Math.random() * 6) + 1;
        this.addFloatingText(targetPxX, targetPxY - 14, `DICE: ${roll}`, '#FEF08A');
        this.callbacks.onSystemMessage(`[DICE] ${this.player.displayName} melempar Dice Block -> ${roll}!`, 'system');
      } else if (fgId === 151) {
        const spin = Math.floor(Math.random() * 37);
        const col = spin === 0 ? '#34D399' : spin % 2 === 0 ? '#E2E8F0' : '#FCA5A5';
        this.addFloatingText(targetPxX, targetPxY - 14, `SPIN: ${spin}`, col);
        this.callbacks.onSystemMessage(`[ROULETTE] ${this.player.displayName} memutar Roulette Wheel -> ${spin}!`, 'system');
      } else if (fgId === 152) {
        const notes = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
        const note = notes[(tx + ty) % notes.length];
        this.addFloatingText(targetPxX, targetPxY - 14, `NOTE ${note}`, '#7CE2F7');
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

    // Place block / seed mode OR Magplant 5000 Remote placement!
    if (
      !forcePunch &&
      ((this.toolMode === 'block' && this.selectedBlockId !== null) ||
        this.toolMode === 'magplant_remote')
    ) {
      let placeDef: BlockDefinition | undefined;
      let usingRemote = false;
      let remoteMachine: CollectorMachineData | null = null;

      if (this.toolMode === 'magplant_remote') {
        remoteMachine = this.getActiveMagplantRemote();
        if (!remoteMachine) {
          if (isInitialClick) {
            soundEngine.play('error');
            this.addFloatingText(targetPxX, targetPxY - 12, 'Remote belum terhubung!', '#FCA5A5');
            this.callbacks.onSystemMessage(
              'Pasang Magplant Remote dulu dengan klik Wrench [E] pada Magplant 5000.',
              'warning'
            );
          }
          this.actionCooldown = 0.25;
          return;
        }
        const canUseRemote =
          remoteMachine.allowPublicRemote ||
          hasMinRole(this.player.role, 'admin') ||
          remoteMachine.ownerId === this.actorId ||
          remoteMachine.ownerName.toLowerCase() === this.player.displayName.toLowerCase();
        if (!canUseRemote) {
          if (isInitialClick) {
            soundEngine.play('error');
            this.addFloatingText(targetPxX, targetPxY - 12, 'Remote terkunci!', '#FCA5A5');
          }
          this.actionCooldown = 0.25;
          return;
        }
        placeDef = remoteMachine.itemBlockId ? getBlock(remoteMachine.itemBlockId) : undefined;
        usingRemote = true;
      } else if (this.selectedBlockId !== null) {
        placeDef = getBlock(this.selectedBlockId);
      }

      const consumePlacement = (): boolean => {
        if (!placeDef) return false;
        if (!usingRemote || !remoteMachine) {
          return this.callbacks.onConsumeSelectedBlock(placeDef.id);
        }
        const latest = this.collectors.get(remoteMachine.tileKey);
        if (!latest) return false;
        const consumed = consumeOneFromCollectorRemote(latest);
        if (!consumed.ok) {
          if (isInitialClick) {
            soundEngine.play('error');
            this.addFloatingText(
              targetPxX,
              targetPxY - 12,
              `Stok Magplant (${placeDef.name}) habis!`,
              '#FDE68A'
            );
          }
          return false;
        }
        this.collectors.set(latest.tileKey, consumed.machine);
        remoteMachine = consumed.machine;
        return true;
      };

      if (usingRemote && (!placeDef || !remoteMachine || remoteMachine.itemCount <= 0)) {
        // When tile is empty and remote is out of stock, warn cleanly instead of punching air
        if (fgId === AIR_ID && bgId === AIR_ID) {
          if (isInitialClick) {
            soundEngine.play('error');
            this.addFloatingText(
              targetPxX,
              targetPxY - 12,
              placeDef ? `Stok Magplant (${placeDef.name}) kosong!` : 'Magplant kosong!',
              '#FDE68A'
            );
          }
          this.actionCooldown = 0.25;
          return;
        }
        // If tile is occupied and stock is 0, allow fall-through to punch (BFG!)
        placeDef = undefined;
      }

      if (placeDef) {
        const def = placeDef;
        // Live in-world Seed Splicing when planting a seed onto an existing seed tree!
        if (def.isSeed && def.seedOf && isSeedId(fgId)) {
          const existingParentId = getBlockIdForSeed(fgId);
          if (existingParentId && existingParentId !== def.seedOf) {
            const splicedTargetId = trySpliceTree(existingParentId, def.seedOf);
            if (splicedTargetId) {
              const targetSeedId = getSeedIdForBlock(splicedTargetId);
              const targetDef = getBlock(splicedTargetId);
              if (targetDef && targetSeedId !== null && getBlock(targetSeedId)) {
                if (!consumePlacement()) {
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
                this.punchHandAlt = !this.punchHandAlt;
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

          if (!consumePlacement()) {
            this.actionCooldown = 0.2;
            return;
          }
          this.world.fg[idx] = def.id;
          if (getCollectorKind(def.id)) {
            const cKey = makeCollectorKey(tx, ty);
            this.collectors.set(
              cKey,
              createDefaultCollector(tx, ty, def.id, this.actorId, this.player.displayName)
            );
          }
          if (def.id === 17) {
            this.world.spawnX = tx;
            this.world.spawnY = ty;
          }
          if (isDisplayBoxBlock(def.id)) {
            const dbKey = makeDisplayBoxKey(tx, ty);
            this.displayBoxes.set(dbKey, {
              tileKey: dbKey,
              tx,
              ty,
              ownerId: this.actorId,
              ownerName: this.player.displayName,
              itemBlockId: null,
              itemCount: 0,
              updatedAt: Date.now(),
            });
          }
          this.paintTileWithNeighbors(tx, ty);
          this.world.dirty = true;
          this.blocksPlaced += 1;
          this.punchHandAlt = !this.punchHandAlt;
          this.player.punchTimer = 0.16;
          this.spawnBurst(targetPxX, targetPxY, usingRemote ? '#38BDF8' : def.accentColor, 6, 90);
          soundEngine.play(def.isLock ? 'lock' : 'place');

          // Planting a Growtopia Seed (Block Seed or Wearable Gear Seed) creates a live fruiting tree!
          if (def.isSeed && (def.seedOf || def.seedOfWearable)) {
            const tileKey = makeTileKey(tx, ty);
            const treeBlockId = def.seedOf ?? def.id;
            const dur = computeTreeGrowDurationMs(treeBlockId);
            this.plantedTrees.set(tileKey, {
              tileKey,
              tx,
              ty,
              blockId: treeBlockId,
              plantedAtMs: Date.now(),
              growDurationMs: dur,
              fruitCount: def.seedOfWearable ? 1 : computeFruitCount(tx, ty, treeBlockId),
            });
            this.addFloatingText(
              targetPxX,
              targetPxY - 14,
              def.seedOfWearable
                ? `Tanam Gear (${Math.ceil(dur / 1000)}d)`
                : `Tanam (${Math.ceil(dur / 1000)}d)`,
              def.seedOfWearable ? '#FDE047' : '#6EE7B7'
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
            this.spawnBurst(targetPxX, targetPxY, def.id === 7188 ? '#60A5FA' : '#FDE047', 22, 190);
            this.addFloatingText(
              targetPxX,
              targetPxY - 18,
              `${def.code} LOCKED!`,
              def.id === 7188 ? '#BAE6FD' : '#FDE047'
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
          this.callbacks.onTileDelta?.(tx, ty, def.id, undefined);
          this.pushHud(true);
          this.actionCooldown = 0.16;
          return;
        }

        if (def.layer === 'background' && bgId === AIR_ID) {
          if (!consumePlacement()) {
            this.actionCooldown = 0.2;
            return;
          }
          this.world.bg[idx] = def.id;
          this.paintCachedTile(tx, ty);
          this.world.dirty = true;
          this.blocksPlaced += 1;
          this.punchHandAlt = !this.punchHandAlt;
          this.player.punchTimer = 0.16;
          this.spawnBurst(targetPxX, targetPxY, usingRemote ? '#38BDF8' : def.baseColor, 5, 75);
          soundEngine.play('place');
          this.refreshStorageMetrics();
          this.callbacks.onWorldModified(this.world, 'place_bg');
          this.callbacks.onTileDelta?.(tx, ty, undefined, def.id);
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
      this.punchHandAlt = !this.punchHandAlt;
      this.player.punchTimer = 0.14;
      this.actionCooldown = 0.18;
      return;
    }

    const blockId = targetLayer === 'fg' ? fgId : bgId;
    const def = getBlock(blockId);
    if (!def) return;

    this.punchHandAlt = !this.punchHandAlt;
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
    const isLockTarget = def.isLock === true;
    const hitPower =
      !isLockTarget && Number.isFinite(def.hardness) ? 1 + this.gearBonuses.breakPower : 1;
    const hits = (existing ? existing.hits : 0) + hitPower;
    this.spawnWeaponSlash(targetPxX, targetPxY);

    if (hits >= requiredHits) {
      // Protect non-empty Magplant / Gaia / Tesseract machines so stored items are never accidentally destroyed
      if (targetLayer === 'fg' && getCollectorKind(blockId)) {
        const cKey = makeCollectorKey(tx, ty);
        const storedMachine = this.collectors.get(cKey);
        if (storedMachine && storedMachine.itemCount > 0) {
          this.damageMap.delete(damageKey);
          soundEngine.play('error');
          this.addFloatingText(
            targetPxX,
            targetPxY - 14,
            `Isi masih ${storedMachine.itemCount}x! Ambil via Wrench [E]`,
            '#FCA5A5'
          );
          if (isInitialClick) {
            this.callbacks.onSystemMessage(
              `${getCollectorLabel(storedMachine.kind)} (${tx},${ty}) masih menyimpan ${storedMachine.itemCount} item. Ambil dulu lewat Wrench [E] sebelum menghancurkan mesin.`,
              'warning'
            );
          }
          return;
        }
        this.collectors.delete(cKey);
        if (this.activeRemoteTileKey === cKey) {
          this.activeRemoteTileKey = null;
          this.pushHud(true);
        }
      }

      // Break block!
      this.damageMap.delete(damageKey);
      if (targetLayer === 'fg') {
        this.world.fg[idx] = AIR_ID;
      } else {
        this.world.bg[idx] = AIR_ID;
      }
      this.paintTileWithNeighbors(tx, ty);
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

      if (targetLayer === 'fg' && def.isSeed && def.seedOfWearable) {
        // Harvest a plantable Wearable Gear Tree!
        const tree = this.plantedTrees.get(tKey);
        const yld = computeHarvestYield(tree, nowMs);
        this.plantedTrees.delete(tKey);
        harvestBonusGems = yld.bonusGems;

        if (yld.stage === 'mature') {
          this.spawnBurst(targetPxX, targetPxY - 6, def.baseColor, 20, 175);
          this.spawnBurst(targetPxX, targetPxY - 6, '#FDE047', 14, 150);
          this.shockwaves.push({
            x: targetPxX,
            y: targetPxY - 4,
            r: 4,
            maxR: 62,
            color: '#FDE047',
            lineWidth: 3,
            life: 0.45,
            maxLife: 0.45,
          });
          this.callbacks.onGainWearable?.(def.seedOfWearable);
          // 50% chance to return 1 Gear Seed on mature harvest
          if (Math.random() < 0.5) {
            this.drops.push({
              id: this.nextDropId++,
              kind: 'block',
              blockId: def.id,
              amount: 1,
              x: targetPxX + 6,
              y: targetPxY - 2,
              vx: 36 + Math.random() * 20,
              vy: (Math.random() - 0.5) * 30,
              age: 0,
              pickupDelay: 0.42,
            });
          }
        } else {
          // Harvested early -> return 1 gear seed safely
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
      } else if (targetLayer === 'fg' && def.isSeed && def.seedOf) {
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
        } else if (targetLayer === 'fg' && isDisplayBoxBlock(def.id)) {
          const dbKey = makeDisplayBoxKey(tx, ty);
          const stored = this.displayBoxes.get(dbKey);
          if (stored?.itemBlockId && stored.itemCount > 0) {
            this.drops.push({
              id: this.nextDropId++,
              kind: 'block',
              blockId: stored.itemBlockId,
              amount: stored.itemCount,
              x: targetPxX + 6,
              y: targetPxY - 4,
              vx: 26,
              vy: -16,
              age: 0,
              pickupDelay: 0.32,
            });
            this.addFloatingText(targetPxX, targetPxY - 22, 'Item pajangan jatuh!', '#FEF08A');
          }
          this.displayBoxes.delete(dbKey);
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
      this.callbacks.onTileDelta?.(
        tx,
        ty,
        targetLayer === 'fg' ? AIR_ID : undefined,
        targetLayer === 'bg' ? AIR_ID : undefined
      );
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

      try {
        this.update(dt);
        this.render();
      } catch (err) {
        console.error('[GrowVault] Frame tick recovered from error:', err);
      }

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

    // Decay shockwaves & screen flash even during hitstop/death
    this.updateShockwaves(dt);

    // Sim-level hitstop freeze on heavy breaks / big catches (note: jumpQueued stays latched!)
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateParticles(dt * 0.25);
      return;
    }

    // Player death countdown & automatic respawn at Main Door
    if (this.isDead) {
      this.respawnTimer = Math.max(0, this.respawnTimer - dt);
      const tenths = Math.ceil(this.respawnTimer * 10);
      if (tenths !== this.lastRespawnTenths) {
        this.lastRespawnTenths = tenths;
        this.pushHud(true);
      }
      this.updateDoorAnimations(dt);
      this.updateDrops(dt);
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);
      if (this.respawnTimer <= 0) {
        this.respawnPlayer(true);
      }
      return;
    }

    // Respawn shield, hazard cooldown & gentle passive HP regeneration
    if (this.respawnShieldTimer > 0) {
      this.respawnShieldTimer = Math.max(0, this.respawnShieldTimer - dt);
    }
    if (this.hazardCooldown > 0) {
      this.hazardCooldown = Math.max(0, this.hazardCooldown - dt);
    }
    if (this.hp < this.maxHp) {
      if (this.hpRegenDelay > 0) {
        this.hpRegenDelay = Math.max(0, this.hpRegenDelay - dt);
      } else {
        this.hp = Math.min(this.maxHp, this.hp + dt * (7 + this.gearBonuses.hpRegenBonus));
        if (Math.round(this.hp) !== this.lastPushedHp && this.elapsedTime - this.lastHudPushAt > 0.25) {
          this.pushHud(true);
        }
      }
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
      speedMult: this.modFlags.speedMult * this.serverSpeedMultiplier * (1 + this.gearBonuses.speedBonus),
      isTileBlocked: (tx, ty) => this.isLockedDoorTile(tx, ty),
    };
    this.jumpWasHeld = jumpHeld;

    const phys = stepPlayerPhysics(this.player, this.world, input, dt);
    if (phys.jumped) {
      if (this.gearBonuses.jumpBonus > 0) {
        this.player.vy *= 1 + this.gearBonuses.jumpBonus * 0.65;
      }
      soundEngine.play('jump');
      const shoeItem = getWearable(this.equippedGear.shoes);
      const wingItem = getWearable(this.equippedGear.back);
      const jumpCol = wingItem?.glowColor || shoeItem?.glowColor || '#E2E8F0';
      this.spawnBurst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h, jumpCol, wingItem ? 7 : 4, 75);
    }

    // V3.7 Ambient Wearable Particle Trails (wings, shoes, ances, inferno hair)
    if (!this.modFlags.invis && this.vfxQuality !== 'low') {
      this.ambientVfxAccum += dt;
      const interval = this.vfxQuality === 'max' ? 0.08 : 0.14;
      if (this.ambientVfxAccum >= interval) {
        this.ambientVfxAccum = 0;
        const pcx = this.player.x + this.player.w * 0.5;
        const pfoot = this.player.y + this.player.h;
        const wing = getWearable(this.equippedGear.back);
        if (wing && !this.player.grounded) {
          const wCol =
            wing.id === 'wing_rainbow'
              ? ['#EC4899', '#F59E0B', '#22C55E', '#38BDF8', '#A855F7'][Math.floor(this.elapsedTime * 12) % 5]
              : wing.glowColor;
          this.spawnBurst(pcx - this.player.facing * 10, pfoot - 14, wCol, this.vfxQuality === 'max' ? 2 : 1, 36);
        }
        const shoes = getWearable(this.equippedGear.shoes);
        if (
          shoes &&
          this.player.grounded &&
          Math.abs(this.player.vx) > 95 &&
          (shoes.id === 'shoes_flame' || shoes.id === 'shoes_air_rob' || shoes.id === 'shoes_angel' || shoes.id === 'shoes_cyan')
        ) {
          this.spawnBurst(pcx - this.player.facing * 4, pfoot - 2, shoes.glowColor, 1, 32);
        }
        const ances = getWearable(this.equippedGear.ances);
        if (ances && Math.random() < 0.45) {
          const ax = pcx - this.player.facing * 17;
          const ay = pfoot - 30 + Math.sin(this.elapsedTime * 3.8) * 3.2;
          this.spawnBurst(ax, ay, ances.secondaryColor, 1, 22);
        }
        if (this.equippedGear.hair === 'hair_inferno' && Math.random() < 0.5) {
          this.spawnBurst(pcx + (Math.random() - 0.5) * 10, pfoot - 34, Math.random() < 0.5 ? '#F97316' : '#FEF08A', 1, 24);
        }
      }
    }
    if (phys.landed) {
      soundEngine.play('land');
      this.spawnBurst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h, '#CBD5E1', 5, 70);
    }
    if (phys.waterSplash) {
      soundEngine.play('splash');
      this.spawnBurst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h - 4, '#BAE6FD', 8, 95);
      this.spawnBurst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h - 2, '#38BDF8', 5, 75);
    }
    if (phys.bounced) {
      soundEngine.play('bounce');
      this.trauma = Math.min(1, this.trauma + 0.18);
      this.spawnBurst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h, '#FDE047', 10, 140);
    }
    if (phys.lavaHit) {
      const hz = this.detectHazardCause();
      this.damagePlayer(hz.damage, hz.cause);
    }

    // Void fall death check
    if (!this.isDead && this.player.y > this.world.height * TILE_SIZE + 56) {
      this.killPlayer('Jatuh ke jurang');
    }

    // Active fishing state machine
    this.updateFishing(dt);

    // Hold-to-punch / place cooldown
    this.actionCooldown = Math.max(0, this.actionCooldown - dt);
    if (this.pointerDown && !this.inputBlockedByUi && !this.isDead) {
      this.tryPointerAction(false);
    } else if (this.touchState.action && !this.inputBlockedByUi && !this.isDead && this.actionCooldown <= 0) {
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
    updateNpcs(this.npcs, dt, this.player.x, this.player.y, (tx, ty) => this.isNpcGroundTile(tx, ty));
    this.updateRemotePlayers(dt);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);

    // Push discrete integer coordinate, water state, or nearby door changes to React HUD at most ~8Hz
    const tx = Math.floor((this.player.x + this.player.w * 0.5) / TILE_SIZE);
    const ty = Math.floor((this.player.y + this.player.h * 0.5) / TILE_SIZE);
    const doorNear = this.getNearbyDoor();
    const doorKey = doorNear ? `${doorNear.tx},${doorNear.ty}:${doorNear.destination}` : '';
    const fishState: 'idle' | 'waiting' | 'bite' =
      this.activeFishing?.state === 'bite'
        ? 'bite'
        : this.activeFishing?.state === 'waiting'
        ? 'waiting'
        : 'idle';
    if (
      (tx !== this.lastTileX ||
        ty !== this.lastTileY ||
        doorKey !== this.lastNearbyDoorKey ||
        this.player.inWater !== this.lastInWater ||
        fishState !== this.lastFishingHudState) &&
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

    const hasCollectors = this.collectors.size > 0;

    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += dt;

      // Magplant 5000 (inserted item filter -> 100k storage) & GAUT (Gaia Seeds / Tesseract Blocks -> 5k storage)
      let absorbedByCollector = false;
      if (hasCollectors && d.age > 0.12 && d.kind === 'block' && typeof d.blockId === 'number') {
        let nearestDist = Infinity;
        let targetMachine: CollectorMachineData | null = null;
        let activeRadiusPx = 14 * TILE_SIZE;

        for (const machine of this.collectors.values()) {
          if (!canCollectorAttractDrop(machine, d)) continue;
          const idx = machine.ty * this.world.width + machine.tx;
          const fgAt = idx >= 0 && idx < this.world.fg.length ? this.world.fg[idx] : AIR_ID;
          if (getCollectorKind(fgAt) !== machine.kind) continue;

          const radiusPx = getCollectorRadiusTiles(machine.kind) * TILE_SIZE;
          const mx = (machine.tx + 0.5) * TILE_SIZE;
          const my = (machine.ty + 0.5) * TILE_SIZE;
          const dist = Math.hypot(mx - d.x, my - d.y);
          if (dist < radiusPx && dist < nearestDist) {
            nearestDist = dist;
            targetMachine = machine;
            activeRadiusPx = radiusPx;
          }
        }

        if (targetMachine && nearestDist < activeRadiusPx) {
          const targetMx = (targetMachine.tx + 0.5) * TILE_SIZE;
          const targetMy = (targetMachine.ty + 0.5) * TILE_SIZE;
          const pullAngle = Math.atan2(targetMy - d.y, targetMx - d.x);
          const pullSpeed = Math.min(440, 150 + (activeRadiusPx - nearestDist) * 0.98);
          d.vx += Math.cos(pullAngle) * pullSpeed * 5.5 * dt;
          d.vy += Math.sin(pullAngle) * pullSpeed * 5.5 * dt;

          const trailColor =
            targetMachine.kind === 'gaia'
              ? '#22C55E'
              : targetMachine.kind === 'tesseract'
              ? '#A855F7'
              : '#34D399';
          const tagLabel =
            targetMachine.kind === 'gaia'
              ? 'GAIA'
              : targetMachine.kind === 'tesseract'
              ? 'TESSERACT'
              : 'MAGPLANT';

          if (Math.random() < 0.18) {
            this.spawnParticleRaw(
              d.x + (Math.random() - 0.5) * 6,
              d.y + (Math.random() - 0.5) * 6,
              (Math.random() - 0.5) * 20,
              (Math.random() - 0.5) * 20,
              2,
              trailColor,
              0.25,
              0
            );
          }

          if (nearestDist < 18) {
            const absRes = absorbDropIntoCollector(targetMachine, d.blockId, d.amount);
            if (absRes.absorbed > 0) {
              this.collectors.set(targetMachine.tileKey, absRes.machine);
              const itemDef = getBlock(d.blockId);
              soundEngine.play('command');
              this.addFloatingText(
                targetMx,
                targetMy - 12,
                `+${absRes.absorbed} ${itemDef?.name ?? 'Item'} -> [${tagLabel} x${absRes.machine.itemCount}]`,
                trailColor
              );
              for (let p = 0; p < 8; p++) {
                const pa = (p / 8) * Math.PI * 2;
                this.spawnParticleRaw(
                  targetMx,
                  targetMy,
                  Math.cos(pa) * 55,
                  Math.sin(pa) * 55,
                  2.5,
                  p % 2 === 0 ? trailColor : '#BAE6FD',
                  0.35,
                  0
                );
              }
              if (this.activeRemoteTileKey === targetMachine.tileKey) {
                this.pushHud(false);
              }
              if (absRes.remainder <= 0) {
                this.drops.splice(i, 1);
                absorbedByCollector = true;
              } else {
                d.amount = absRes.remainder;
              }
            }
          }
        }
      }

      if (absorbedByCollector) continue;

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
          const bonusAmt =
            this.gearBonuses.gemBonusPct > 0
              ? Math.max(d.amount, Math.round(d.amount * (1 + this.gearBonuses.gemBonusPct)))
              : d.amount;
          this.callbacks.onGainGems(bonusAmt);
          soundEngine.play('gem');
          const label = bonusAmt > d.amount ? `+${bonusAmt} Gems [BONUS]` : `+${bonusAmt} Gems`;
          this.addFloatingText(d.x, d.y - 10, label, d.gemColor || '#34D399');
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
    const roundedHp = Math.round(this.hp);
    const fishState: 'idle' | 'waiting' | 'bite' =
      this.activeFishing?.state === 'bite'
        ? 'bite'
        : this.activeFishing?.state === 'waiting'
        ? 'waiting'
        : 'idle';
    const remoteMachine = this.getActiveMagplantRemote();
    const activeRemote = remoteMachine
      ? {
          tileKey: remoteMachine.tileKey,
          tx: remoteMachine.tx,
          ty: remoteMachine.ty,
          itemBlockId: remoteMachine.itemBlockId,
          itemCount: remoteMachine.itemCount,
        }
      : null;
    const remoteSig = activeRemote
      ? `${activeRemote.tileKey}:${activeRemote.itemBlockId ?? 0}:${activeRemote.itemCount}`
      : '';
    if (
      !force &&
      tx === this.lastTileX &&
      ty === this.lastTileY &&
      doorKey === this.lastNearbyDoorKey &&
      this.player.inWater === this.lastInWater &&
      roundedHp === this.lastPushedHp &&
      fishState === this.lastFishingHudState &&
      remoteSig === this.lastRemoteSignature
    ) {
      return;
    }
    this.lastTileX = tx;
    this.lastTileY = ty;
    this.lastNearbyDoorKey = doorKey;
    this.lastInWater = this.player.inWater;
    this.lastPushedHp = roundedHp;
    this.lastFishingHudState = fishState;
    this.lastRemoteSignature = remoteSig;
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
      hp: roundedHp,
      maxHp: this.maxHp,
      isDead: this.isDead,
      respawnTimer: Number(this.respawnTimer.toFixed(1)),
      deathCause: this.deathCause || undefined,
      fishingState: fishState,
      activeRemote,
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

    // Radiant classic Growtopia Sun / Moon disc with soft rotating rays
    const sunX = this.viewW * 0.84 - this.camX * 0.03;
    const sunY = this.viewH * 0.2;
    if (!pal.stars) {
      ctx.save();
      ctx.translate(sunX, sunY);
      ctx.rotate(this.elapsedTime * 0.045);
      ctx.fillStyle = 'rgba(255, 250, 200, 0.09)';
      for (let r = 0; r < 8; r++) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-14, -135);
        ctx.lineTo(14, -135);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.fillStyle = pal.sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 252, 224, 0.28)';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.sunColor;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 30, 0, Math.PI * 2);
    ctx.fill();
    if (!pal.stars) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(sunX - 8, sunY - 8, 10, 0, Math.PI * 2);
      ctx.fill();
    }

    // Iconic puffy stepped Growtopia pixel clouds
    for (const c of this.clouds) {
      const cx = Math.floor(c.x - this.camX * 0.08) % (this.viewW + 340);
      const drawX = cx < -c.w ? cx + this.viewW + 340 : cx;
      const cy = Math.floor(c.y);
      const w = Math.floor(c.w);
      // Soft lower blue-white cloud shadow base
      ctx.fillStyle = pal.cloudShade;
      ctx.fillRect(drawX + 4, cy + 16, w - 8, 14);
      ctx.fillRect(drawX, cy + 10, w, 14);
      // Crisp bright white puffy body
      ctx.fillStyle = pal.cloudColor;
      ctx.fillRect(drawX + 4, cy + 5, w - 8, 16);
      ctx.fillRect(drawX + Math.floor(w * 0.14), cy - 4, Math.floor(w * 0.34), 14);
      ctx.fillRect(drawX + Math.floor(w * 0.34), cy - 11, Math.floor(w * 0.36), 18);
      ctx.fillRect(drawX + Math.floor(w * 0.62), cy - 2, Math.floor(w * 0.24), 12);
      // Subtle top sunlit rim
      if (!pal.stars) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.fillRect(drawX + Math.floor(w * 0.36), cy - 11, Math.floor(w * 0.32), 3);
      }
    }

    // Classic Growtopia layered distant mountain peaks & rolling sunlit green hills
    this.drawParallaxHills(ctx, pal.hillFar, 0.12, this.viewH * 0.61, 44, 0.0042, 'rgba(220,248,255,0.22)');
    this.drawParallaxHills(ctx, pal.hillNear, 0.22, this.viewH * 0.71, 28, 0.0064, pal.stars ? 'rgba(148,163,184,0.12)' : 'rgba(152,245,122,0.34)');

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
          fgId !== 7188 &&
          fgId !== 56 &&
          fgId !== 57 &&
          fgId !== 146 &&
          fgId !== 5638 &&
          fgId !== 147 &&
          fgId !== 148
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
            : fgId === 7188 || fgId === 50
            ? `rgba(96, 165, 250, ${(pulse + 0.03).toFixed(2)})`
            : fgId === 57 || fgId === 146 || fgId === 5638
            ? `rgba(52, 211, 153, ${(pulse + 0.04).toFixed(2)})`
            : fgId === 148
            ? `rgba(168, 85, 247, ${(pulse + 0.04).toFixed(2)})`
            : fgId === 34 || fgId === 53
            ? `rgba(251, 146, 60, ${pulse.toFixed(2)})`
            : fgId === 33
            ? `rgba(253, 224, 71, ${pulse.toFixed(2)})`
            : `rgba(110, 231, 183, ${pulse.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(cx, cy, fgId === 51 || fgId === 7188 ? TILE_SIZE * 0.85 : TILE_SIZE * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Active tile damage cracks, physical punch jiggle recoil & comic impact star (fg + bg)
    for (const dmg of this.damageMap.values()) {
      const idx = Math.floor(dmg.key / 2);
      const tx = idx % this.world.width;
      const ty = Math.floor(idx / this.world.width);
      const id = dmg.layer === 'fg' ? this.world.fg[idx] : this.world.bg[idx];
      const def = getBlock(id);
      if (def) {
        const reqHits = Number.isFinite(def.hardness) ? def.hardness : 3;
        const isFlash = dmg.flashTimer > 0;
        const jiggleX = isFlash ? Math.sin(dmg.flashTimer * 240 + dmg.hits * 2.1) * 1.5 : 0;
        const jiggleY = isFlash ? Math.cos(dmg.flashTimer * 190 + dmg.hits * 1.7) * 1.1 : 0;
        if (isFlash && dmg.layer === 'fg') {
          const hitSprite = getBlockSprite(id);
          if (hitSprite) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(hitSprite, tx * TILE_SIZE + jiggleX, ty * TILE_SIZE + jiggleY, TILE_SIZE, TILE_SIZE);
          }
        }
        this.drawCracks(
          ctx,
          tx * TILE_SIZE + jiggleX,
          ty * TILE_SIZE + jiggleY,
          dmg.hits / reqHits,
          isFlash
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

    // World NPCs & Bots + Real-Time Multiplayer Peers
    this.drawNpcs(ctx);
    this.drawRemotePlayers(ctx);

    // Floating collectible drops (faceted Growtopia Gems & crisp beveled item boxes!)
    for (const d of this.drops) {
      const bob = Math.sin(this.elapsedTime * 4.2 + d.id * 1.3) * 2.5;
      if (d.kind === 'gem') {
        const gx = Math.round(d.x);
        const gy = Math.round(d.y + bob);
        const baseCol = d.gemColor || '#22C55E';
        // Soft gem aura halo
        ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.beginPath();
        ctx.arc(gx, gy, 8.5, 0, Math.PI * 2);
        ctx.fill();
        // Bold dark pixel outline
        ctx.fillStyle = '#071B27';
        ctx.beginPath();
        ctx.moveTo(gx, gy - 8);
        ctx.lineTo(gx + 6.5, gy);
        ctx.lineTo(gx, gy + 8);
        ctx.lineTo(gx - 6.5, gy);
        ctx.closePath();
        ctx.fill();
        // Base gem body
        ctx.fillStyle = baseCol;
        ctx.beginPath();
        ctx.moveTo(gx, gy - 6);
        ctx.lineTo(gx + 4.8, gy);
        ctx.lineTo(gx, gy + 6);
        ctx.lineTo(gx - 4.8, gy);
        ctx.closePath();
        ctx.fill();
        // Upper-left bright facet
        ctx.fillStyle = 'rgba(255, 255, 255, 0.46)';
        ctx.beginPath();
        ctx.moveTo(gx, gy - 6);
        ctx.lineTo(gx, gy);
        ctx.lineTo(gx - 4.8, gy);
        ctx.closePath();
        ctx.fill();
        // Lower-right shade facet
        ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
        ctx.beginPath();
        ctx.moveTo(gx + 4.8, gy);
        ctx.lineTo(gx, gy + 6);
        ctx.lineTo(gx, gy);
        ctx.closePath();
        ctx.fill();
        // Sparkling specular glint
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(gx - 2, gy - 3.5, 2, 2);
        if (Math.sin(this.elapsedTime * 7 + d.id * 2.1) > 0.62) {
          ctx.fillRect(gx + 2, gy - 6, 1.5, 1.5);
        }
      } else if (d.blockId) {
        const sprite = getBlockSprite(d.blockId);
        if (sprite) {
          const sx = Math.round(d.x - 10);
          const sy = Math.round(d.y - 10 + bob);
          const seedDrop = isSeedId(d.blockId);
          // Classic Growtopia translucent cyan-white beveled floating item box
          ctx.fillStyle = 'rgba(7, 27, 39, 0.85)';
          ctx.fillRect(sx - 1, sy - 1, 22, 22);
          ctx.fillStyle = seedDrop ? 'rgba(22, 92, 68, 0.88)' : 'rgba(26, 98, 128, 0.88)';
          ctx.fillRect(sx, sy, 20, 20);
          ctx.strokeStyle = seedDrop ? '#86EFAC' : '#A6F0FF';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(sx + 0.5, sy + 0.5, 19, 19);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
          ctx.fillRect(sx + 1, sy + 1, 18, 4);
          ctx.drawImage(sprite, sx + 2, sy + 2, 16, 16);
          if (d.amount > 1) {
            ctx.font = '800 8px "JetBrains Mono", monospace';
            ctx.textAlign = 'right';
            ctx.strokeStyle = '#071B27';
            ctx.lineWidth = 2.6;
            ctx.strokeText(String(d.amount), sx + 19, sy + 18.5);
            ctx.fillStyle = '#FFE66D';
            ctx.fillText(String(d.amount), sx + 19, sy + 18.5);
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
        this.toolMode === 'wrench' || this.toolMode === 'rod'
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

      // Ghost preview when placing block / splicing seed (Backpack or Magplant Remote)
      const remotePreview =
        this.toolMode === 'magplant_remote' ? this.getActiveMagplantRemote() : null;
      const previewItemId =
        this.toolMode === 'block'
          ? this.selectedBlockId
          : remotePreview && remotePreview.itemCount > 0
          ? remotePreview.itemBlockId
          : null;
      if (previewItemId && inReach && editable) {
        const def = getBlock(previewItemId);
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

      if (this.toolMode === 'rod' || (this.isRodEquipped() && this.toolMode === 'fist')) {
        const hIdx = this.hoverTileY * this.world.width + this.hoverTileX;
        const hWater =
          this.world.fg[hIdx] === 36 ||
          this.world.bg[hIdx] === 36 ||
          getBlock(this.world.fg[hIdx])?.collision === 'water';
        if (this.toolMode === 'rod') {
          ctx.strokeStyle = inReach && hWater ? '#38BDF8' : 'rgba(248, 113, 113, 0.72)';
        } else {
          ctx.strokeStyle = inReach && hWater ? '#38BDF8' : inReach && editable ? 'rgba(255, 255, 255, 0.92)' : 'rgba(248, 113, 113, 0.72)';
        }
      } else {
        ctx.strokeStyle = inReach && editable ? 'rgba(255, 255, 255, 0.92)' : 'rgba(248, 113, 113, 0.72)';
      }
      ctx.lineWidth = 2;
      ctx.strokeRect(rx + 1, ry + 1, TILE_SIZE - 2, TILE_SIZE - 2);
    }

    // Dramatic Equip Transformation Vertical Light Beam (behind player)
    if (this.equipBeam && !this.isDead) {
      const ratio = Math.max(0, this.equipBeam.life / this.equipBeam.maxLife);
      const px = this.player.x + this.player.w * 0.5;
      const py = this.player.y + this.player.h;
      const bw = this.equipBeam.width * (0.45 + 0.55 * Math.sin(ratio * Math.PI));
      ctx.save();
      const grad = ctx.createLinearGradient(px, py - 240, px, py + 12);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.55, this.equipBeam.color);
      grad.addColorStop(1, this.equipBeam.accent);
      ctx.globalAlpha = ratio * 0.52;
      ctx.fillStyle = grad;
      ctx.fillRect(px - bw * 0.5, py - 240, bw, 250);
      ctx.globalAlpha = ratio * 0.78;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(px - bw * 0.14, py - 210, bw * 0.28, 218);
      ctx.restore();
    }

    // V3.8 Dahsyat Aura Farming behind-player layers (afterimages, rune circle, volumetric sky pillar, energy flames)
    this.drawAuraFarmingBehind(ctx);

    // Player Avatar (with 7-slot Wearables: Ances, Wing, Shoes, Shirt, Hair, Hat, Hand)
    this.drawPlayer(ctx);

    // V3.8 Dahsyat Aura Farming front layers (3D orbiting diamond shards & crackling mini-arcs)
    this.drawAuraFarmingFront(ctx);

    // Weapon swing glowing crescent slash arcs
    for (const sl of this.slashArcs) {
      const t = 1 - sl.life / sl.maxLife;
      const alpha = Math.max(0, 1 - t);
      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.rotate(sl.angle);
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = sl.color;
      ctx.lineWidth = Math.max(1.5, 6 * alpha);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, sl.radius * (0.78 + t * 0.32), -0.95, 0.95);
      ctx.stroke();
      ctx.strokeStyle = sl.accent;
      ctx.lineWidth = Math.max(0.8, 2.2 * alpha);
      ctx.beginPath();
      ctx.arc(0, 0, sl.radius * (0.82 + t * 0.32), -0.72, 0.72);
      ctx.stroke();
      ctx.restore();
    }

    // Fishing rod, curved line, bobber & '! TARIK !' prompt
    this.drawFishingOverlay(ctx);

    // Translucent water sheen & foam line drawn over the player's submerged body
    this.drawWaterForegroundSheen(ctx, minTx, maxTx, minTy, maxTy);

    // V3.8 Erupting Water Geysers, Forked Sky Lightning & Leaping Pixel Fish showcase!
    this.drawWaterGeysers(ctx);
    this.drawLightningBolts(ctx);
    this.drawLeapingFishes(ctx);

    // Shockwave rings (fishing ripples, dramatic catches, death & respawn)
    for (const sw of this.shockwaves) {
      const alpha = Math.max(0, sw.life / sw.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = Math.max(0.8, sw.lineWidth * alpha);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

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

    // V3.8 Cinematic contrast vignette & radial anime speed-lines during peak Aura Farming!
    this.drawAuraScreenOverlay(ctx);

    // Dramatic screen flash (rarity-scaled fish catches, hazard hits, death, respawn)
    if (this.screenFlash.alpha > 0.004) {
      ctx.fillStyle = this.screenFlash.color;
      ctx.globalAlpha = this.screenFlash.alpha;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private drawParallaxHills(
    ctx: CanvasRenderingContext2D,
    color: string,
    factor: number,
    baseY: number,
    amp: number,
    freq: number,
    crestHighlight?: string
  ): void {
    const offset = this.camX * factor;
    const step = 20;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, this.viewH);
    const pts: Array<[number, number]> = [];
    for (let sx = 0; sx <= this.viewW + step; sx += step) {
      const wx = sx + offset;
      const y = Math.round(
        baseY + Math.sin(wx * freq) * amp + Math.cos(wx * freq * 0.47) * (amp * 0.55)
      );
      pts.push([sx, y]);
      ctx.lineTo(sx, y);
    }
    ctx.lineTo(this.viewW, this.viewH);
    ctx.closePath();
    ctx.fill();

    if (crestHighlight && pts.length > 1) {
      ctx.strokeStyle = crestHighlight;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1] + 2);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i][0], pts[i][1] + 2);
      }
      ctx.stroke();
    }
  }

  private drawCracks(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    ratio: number,
    flash: boolean
  ): void {
    // Deeper 4-stage classic Growtopia pixel-stepped jagged fracture cracks
    const dark = 'rgba(6, 10, 14, 0.92)';
    const core = 'rgba(0, 0, 0, 0.96)';
    const rim = 'rgba(255, 255, 255, 0.28)';
    const seg = (x: number, y: number, w: number, h: number) => {
      ctx.fillStyle = rim;
      ctx.fillRect(px + x + 1, py + y + 1, w, h);
      ctx.fillStyle = dark;
      ctx.fillRect(px + x, py + y, w, h);
    };
    // Stage 1: initial center impact fissure
    seg(13, 13, 5, 4);
    seg(10, 10, 3, 3);
    seg(18, 11, 3, 3);
    // Stage 2: radiating hairline cracks
    if (ratio >= 0.25) {
      seg(7, 6, 4, 4);
      seg(21, 8, 4, 3);
      seg(11, 17, 4, 5);
      seg(9, 22, 3, 3);
    }
    // Stage 3: heavy forked fractures
    if (ratio >= 0.5) {
      seg(18, 17, 4, 4);
      seg(22, 21, 5, 4);
      seg(4, 16, 6, 3);
      seg(23, 13, 5, 3);
      seg(14, 24, 3, 5);
    }
    // Stage 4: about to shatter — deep dark center crater + edge splits
    if (ratio >= 0.75) {
      ctx.fillStyle = core;
      ctx.fillRect(px + 12, py + 12, 8, 7);
      seg(2, 2, 5, 4);
      seg(25, 3, 5, 4);
      seg(2, 25, 6, 4);
      seg(24, 26, 6, 4);
      seg(15, 2, 3, 7);
    }
    // Crisp white flash + comic 4-point white/gold impact star burst on hit
    if (flash) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
      const cx = px + TILE_SIZE * 0.5;
      const cy = py + TILE_SIZE * 0.5;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(3, -3);
      ctx.lineTo(11, 0);
      ctx.lineTo(3, 3);
      ctx.lineTo(0, 11);
      ctx.lineTo(-3, 3);
      ctx.lineTo(-11, 0);
      ctx.lineTo(-3, -3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(2, -2);
      ctx.lineTo(7, 0);
      ctx.lineTo(2, 2);
      ctx.lineTo(0, 7);
      ctx.lineTo(-2, 2);
      ctx.lineTo(-7, 0);
      ctx.lineTo(-2, -2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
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
    } else if (stage === 'sprout' && prog < 0.55) {
      // Stage 2: Young Growtopia sapling stem + small two-color leaf bush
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
    } else if (stage === 'sprout') {
      // Stage 3: Mid-grow half-height Growtopia tree (55%..99%) with tiny unripe fruit buds!
      const ox = Math.round(sway * 1.1);
      ctx.fillStyle = '#0A1620';
      ctx.fillRect(cx - 4, bottomY - 17, 8, 17);
      ctx.fillRect(cx - 6, bottomY - 3, 12, 3);
      ctx.fillStyle = '#5C3A21';
      ctx.fillRect(cx - 3, bottomY - 16, 6, 16);
      ctx.fillStyle = '#7A4F2E';
      ctx.fillRect(cx - 2, bottomY - 16, 2, 15);
      // Fuller half-grown two-tone crown
      ctx.fillStyle = '#0A1620';
      ctx.fillRect(txPx + 2 + ox, tyPx - 2, TILE_SIZE - 4, 19);
      ctx.fillRect(txPx + 6 + ox, tyPx - 6, TILE_SIZE - 12, 5);
      ctx.fillStyle = secondary;
      ctx.fillRect(txPx + 3 + ox, tyPx - 1, TILE_SIZE - 6, 17);
      ctx.fillRect(txPx + 7 + ox, tyPx - 5, TILE_SIZE - 14, 4);
      ctx.fillStyle = primary;
      ctx.fillRect(txPx + 4 + ox, tyPx, TILE_SIZE - 9, 12);
      ctx.fillRect(txPx + 8 + ox, tyPx - 4, TILE_SIZE - 16, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.26)';
      ctx.fillRect(txPx + 6 + ox, tyPx + 1, 6, 3);
      // Tiny unripe buds hinting at imminent harvest
      ctx.fillStyle = fruitColor;
      ctx.fillRect(txPx + 9 + ox, tyPx + 6, 3, 3);
      ctx.fillRect(txPx + 20 + ox, tyPx + 5, 3, 3);
    } else {
      // Stage 4: MATURE Iconic Growtopia Tree — 8 distinct canopy silhouettes + mini block-sprite fruits!
      const isGearTree = Boolean(parent?.seedOfWearable);
      const style = tree.blockId % 8;
      const ox = Math.round(sway);

      // Soft golden/crystal aura behind mature Gear Seed trees
      if (isGearTree) {
        const pulse = 0.16 + 0.08 * Math.sin(this.elapsedTime * 4.5 + tree.tx);
        ctx.fillStyle = `rgba(253, 224, 71, ${pulse.toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(cx + ox, tyPx + 4, 20, 18, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Trunk rendering (palm curves gently; mushroom uses pale stem; crystal uses dark slate; sakura uses twisted dark bark)
      if (style === 3) {
        // Tropical Palm ringed arched trunk
        ctx.fillStyle = '#0A1620';
        ctx.fillRect(cx - 6, bottomY - 4, 12, 4);
        for (let seg = 0; seg < 6; seg++) {
          const sx = Math.round(cx - 3 + Math.sin(seg * 0.48) * 3.5 + (seg > 2 ? ox * 0.4 : 0));
          const sy = bottomY - 4 - seg * 4;
          ctx.fillStyle = '#0A1620';
          ctx.fillRect(sx - 1, sy - 4, 8, 5);
          ctx.fillStyle = seg % 2 === 0 ? '#7A4F2E' : '#5C3A21';
          ctx.fillRect(sx, sy - 3, 6, 4);
          ctx.fillStyle = '#9C6B3F';
          ctx.fillRect(sx, sy - 3, 2, 3);
        }
      } else if (style === 7) {
        // Giant Mushroom plump cream stalk
        ctx.fillStyle = '#0A1620';
        ctx.fillRect(cx - 7, bottomY - 18, 14, 18);
        ctx.fillRect(cx - 9, bottomY - 5, 18, 5);
        ctx.fillStyle = '#E7E5E4';
        ctx.fillRect(cx - 6, bottomY - 17, 12, 17);
        ctx.fillStyle = '#FAFAF9';
        ctx.fillRect(cx - 5, bottomY - 17, 4, 16);
        ctx.fillStyle = '#D6D3D1';
        ctx.fillRect(cx + 2, bottomY - 16, 3, 15);
      } else {
        const trunkDark = style === 4 ? '#1E293B' : style === 5 ? '#2E1810' : '#3F2716';
        const trunkMid = style === 4 ? '#334155' : style === 5 ? '#4A261A' : '#5C3A21';
        const trunkHi = style === 4 ? '#64748B' : style === 5 ? '#6E3B2B' : '#7A4F2E';
        ctx.fillStyle = '#0A1620';
        ctx.fillRect(cx - 5, bottomY - 18, 10, 18);
        ctx.fillRect(cx - 8, bottomY - 4, 16, 4);
        ctx.fillStyle = trunkMid;
        ctx.fillRect(cx - 4, bottomY - 17, 8, 17);
        ctx.fillStyle = trunkHi;
        ctx.fillRect(cx - 3, bottomY - 17, 3, 16);
        ctx.fillStyle = trunkDark;
        ctx.fillRect(cx + 1, bottomY - 16, 2, 14);
        if (style === 5) {
          // Graceful angled bonsai side branches
          ctx.fillStyle = '#0A1620';
          ctx.fillRect(cx - 11, bottomY - 18, 8, 4);
          ctx.fillRect(cx + 3, bottomY - 21, 9, 4);
          ctx.fillStyle = trunkMid;
          ctx.fillRect(cx - 10, bottomY - 17, 7, 2);
          ctx.fillRect(cx + 3, bottomY - 20, 8, 2);
        }
      }

      // 8 distinct Growtopia canopy silhouettes
      let slots: Array<[number, number]>;
      let topGlintY = tyPx - 16;

      if (style === 0) {
        // 0: Classic Blocky Growtopia Oak Crown
        ctx.fillStyle = '#0A1620';
        ctx.fillRect(txPx - 2 + ox, tyPx - 8, TILE_SIZE + 4, 24);
        ctx.fillRect(txPx + 2 + ox, tyPx - 12, TILE_SIZE - 4, 6);
        ctx.fillStyle = secondary;
        ctx.fillRect(txPx - 1 + ox, tyPx - 7, TILE_SIZE + 2, 22);
        ctx.fillRect(txPx + 3 + ox, tyPx - 11, TILE_SIZE - 6, 5);
        ctx.fillStyle = primary;
        ctx.fillRect(txPx + 1 + ox, tyPx - 6, TILE_SIZE - 4, 16);
        ctx.fillRect(txPx + 5 + ox, tyPx - 10, TILE_SIZE - 10, 5);
        ctx.fillStyle = 'rgba(255,255,255,0.24)';
        ctx.fillRect(txPx + 3 + ox, tyPx - 5, 8, 4);
        ctx.fillRect(txPx + 14 + ox, tyPx - 9, 6, 3);
        ctx.fillStyle = 'rgba(0,0,0,0.2)';
        ctx.fillRect(txPx + 1 + ox, tyPx + 10, TILE_SIZE - 2, 4);
        slots = [[4, -3], [20, -2], [12, 4], [5, 7], [21, 7]];
      } else if (style === 1) {
        // 1: Round Lush Bushy Dome Canopy
        ctx.fillStyle = '#0A1620';
        ctx.fillRect(txPx + 6 + ox, tyPx - 13, 20, 4);
        ctx.fillRect(txPx + 1 + ox, tyPx - 10, 30, 6);
        ctx.fillRect(txPx - 3 + ox, tyPx - 5, 38, 16);
        ctx.fillRect(txPx + 1 + ox, tyPx + 10, 30, 5);
        ctx.fillStyle = secondary;
        ctx.fillRect(txPx + 7 + ox, tyPx - 12, 18, 4);
        ctx.fillRect(txPx + 2 + ox, tyPx - 9, 28, 6);
        ctx.fillRect(txPx - 2 + ox, tyPx - 4, 36, 14);
        ctx.fillRect(txPx + 2 + ox, tyPx + 9, 28, 5);
        ctx.fillStyle = primary;
        ctx.fillRect(txPx + 8 + ox, tyPx - 11, 16, 4);
        ctx.fillRect(txPx + 3 + ox, tyPx - 8, 25, 14);
        ctx.fillRect(txPx + ox, tyPx - 3, 31, 9);
        ctx.fillStyle = 'rgba(255,255,255,0.26)';
        ctx.fillRect(txPx + 9 + ox, tyPx - 10, 7, 3);
        ctx.fillRect(txPx + 2 + ox, tyPx - 4, 6, 3);
        ctx.fillRect(txPx + 19 + ox, tyPx - 6, 6, 3);
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(txPx + 2 + ox, tyPx + 9, 28, 4);
        slots = [[5, -4], [20, -4], [12, 2], [2, 5], [23, 5]];
        topGlintY = tyPx - 17;
      } else if (style === 2) {
        // 2: Tiered Pine / Conifer
        const tiers: Array<[number, number, number]> = [
          [tyPx + 4, 36, 10],
          [tyPx - 4, 28, 10],
          [tyPx - 12, 18, 10],
        ];
        for (const [ty, tw, th] of tiers) {
          const lx = Math.round(cx - tw * 0.5 + ox);
          ctx.fillStyle = '#0A1620';
          ctx.fillRect(lx, ty, tw, th);
          ctx.fillStyle = secondary;
          ctx.fillRect(lx + 1, ty + 1, tw - 2, th - 2);
          ctx.fillStyle = primary;
          ctx.fillRect(lx + 2, ty + 1, tw - 5, th - 4);
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.fillRect(lx + 3, ty + 2, Math.max(4, Math.floor(tw * 0.35)), 2);
        }
        ctx.fillStyle = '#0A1620';
        ctx.fillRect(cx - 4 + ox, tyPx - 16, 8, 5);
        ctx.fillStyle = primary;
        ctx.fillRect(cx - 3 + ox, tyPx - 15, 6, 4);
        slots = [[12, -8], [7, 0], [18, 0], [4, 7], [21, 7]];
        topGlintY = tyPx - 20;
      } else if (style === 3) {
        // 3: Tropical Palm with splayed arched fronds
        const crownX = cx + 2 + ox;
        const crownY = tyPx - 2;
        const fronds: Array<[number, number, number, number]> = [
          [-20, -4, 18, 7],
          [-16, -10, 15, 6],
          [2, -10, 16, 6],
          [4, -4, 18, 7],
          [-8, -14, 16, 6],
        ];
        for (const [fx, fy, fw, fh] of fronds) {
          ctx.fillStyle = '#0A1620';
          ctx.fillRect(crownX + fx - 1, crownY + fy - 1, fw + 2, fh + 2);
          ctx.fillStyle = secondary;
          ctx.fillRect(crownX + fx, crownY + fy, fw, fh);
          ctx.fillStyle = primary;
          ctx.fillRect(crownX + fx + 1, crownY + fy, fw - 2, fh - 2);
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.fillRect(crownX + fx + 2, crownY + fy + 1, Math.max(4, fw - 8), 2);
        }
        ctx.fillStyle = '#0A1620';
        ctx.fillRect(crownX - 6, crownY - 2, 12, 6);
        ctx.fillStyle = secondary;
        ctx.fillRect(crownX - 5, crownY - 1, 10, 4);
        slots = [[6, -1], [19, -1], [13, 3], [2, -6], [23, -6]];
        topGlintY = tyPx - 19;
      } else if (style === 4) {
        // 4: Crystal / Tech Spire Tree
        ctx.fillStyle = '#0A1620';
        ctx.fillRect(cx - 16 + ox, tyPx - 1, 32, 13);
        ctx.fillRect(cx - 12 + ox, tyPx - 8, 24, 10);
        ctx.fillRect(cx - 6 + ox, tyPx - 15, 12, 9);
        ctx.fillStyle = secondary;
        ctx.fillRect(cx - 15 + ox, tyPx, 30, 11);
        ctx.fillRect(cx - 11 + ox, tyPx - 7, 22, 9);
        ctx.fillRect(cx - 5 + ox, tyPx - 14, 10, 8);
        ctx.fillStyle = primary;
        ctx.fillRect(cx - 13 + ox, tyPx + 1, 14, 7);
        ctx.fillRect(cx - 9 + ox, tyPx - 6, 12, 7);
        ctx.fillRect(cx - 4 + ox, tyPx - 13, 5, 7);
        ctx.fillStyle = 'rgba(255,255,255,0.42)';
        ctx.fillRect(cx - 4 + ox, tyPx - 13, 2, 6);
        ctx.fillRect(cx - 10 + ox, tyPx - 6, 2, 5);
        ctx.fillRect(cx - 14 + ox, tyPx + 1, 2, 5);
        ctx.fillStyle = fruitColor;
        ctx.fillRect(cx + 2 + ox, tyPx - 11, 2, 4);
        ctx.fillRect(cx + 8 + ox, tyPx - 4, 2, 4);
        slots = [[12, -10], [5, -2], [20, -2], [4, 5], [21, 5]];
        topGlintY = tyPx - 19;
      } else if (style === 5) {
        // 5: Japanese Sakura / Bonsai Pagoda Cloud Pads
        const pads: Array<[number, number, number, number]> = [
          [-21, 3, 18, 9],
          [3, 0, 19, 9],
          [-13, -11, 26, 11],
        ];
        for (const [pxOff, pyOff, pw, ph] of pads) {
          ctx.fillStyle = '#0A1620';
          ctx.fillRect(cx + pxOff + ox, tyPx + pyOff, pw, ph);
          ctx.fillStyle = secondary;
          ctx.fillRect(cx + pxOff + 1 + ox, tyPx + pyOff + 1, pw - 2, ph - 2);
          ctx.fillStyle = primary;
          ctx.fillRect(cx + pxOff + 2 + ox, tyPx + pyOff + 1, pw - 4, ph - 4);
          ctx.fillStyle = 'rgba(255,255,255,0.34)';
          ctx.fillRect(cx + pxOff + 3 + ox, tyPx + pyOff + 2, Math.max(4, pw - 10), 2);
        }
        // Subtle drifting blossom accent dots
        const drift = Math.floor(Math.sin(this.elapsedTime * 3 + tree.tx) * 2);
        ctx.fillStyle = fruitColor;
        ctx.fillRect(cx - 14 + ox + drift, tyPx + 13, 2, 2);
        ctx.fillRect(cx + 12 + ox - drift, tyPx + 11, 2, 2);
        slots = [[12, -8], [1, 4], [21, 1], [6, -7], [18, -7]];
        topGlintY = tyPx - 16;
      } else if (style === 6) {
        // 6: Weeping Willow with gracefully draping swaying vines
        ctx.fillStyle = '#0A1620';
        ctx.fillRect(cx - 18 + ox, tyPx - 8, 36, 14);
        ctx.fillRect(cx - 12 + ox, tyPx - 13, 24, 7);
        ctx.fillStyle = secondary;
        ctx.fillRect(cx - 17 + ox, tyPx - 7, 34, 12);
        ctx.fillRect(cx - 11 + ox, tyPx - 12, 22, 6);
        ctx.fillStyle = primary;
        ctx.fillRect(cx - 15 + ox, tyPx - 6, 30, 8);
        ctx.fillRect(cx - 9 + ox, tyPx - 11, 18, 5);
        // Draping curtains of hanging willow vines
        const vineOffsets = [-16, -11, -6, 4, 9, 14];
        vineOffsets.forEach((vx, idx) => {
          const len = idx === 0 || idx === 5 ? 14 : idx === 2 || idx === 3 ? 11 : 17;
          const vSway = Math.round(Math.sin(this.elapsedTime * 2.8 + tree.tx + idx) * 1.4);
          ctx.fillStyle = '#0A1620';
          ctx.fillRect(cx + vx + ox + vSway - 1, tyPx + 4, 4, len + 1);
          ctx.fillStyle = idx % 2 === 0 ? primary : secondary;
          ctx.fillRect(cx + vx + ox + vSway, tyPx + 4, 2, len);
        });
        ctx.fillStyle = 'rgba(255,255,255,0.24)';
        ctx.fillRect(cx - 9 + ox, tyPx - 10, 9, 2);
        slots = [[4, -4], [20, -4], [12, -8], [2, 6], [22, 6]];
        topGlintY = tyPx - 18;
      } else {
        // 7: Giant Spotted Mushroom Cap Tree
        ctx.fillStyle = '#0A1620';
        ctx.fillRect(cx - 19 + ox, tyPx - 2, 38, 13);
        ctx.fillRect(cx - 15 + ox, tyPx - 9, 30, 9);
        ctx.fillRect(cx - 9 + ox, tyPx - 14, 18, 6);
        // Underside gill rim
        ctx.fillStyle = '#F5F5F4';
        ctx.fillRect(cx - 16 + ox, tyPx + 8, 32, 2);
        // Rich domed mushroom cap
        ctx.fillStyle = secondary;
        ctx.fillRect(cx - 18 + ox, tyPx - 1, 36, 9);
        ctx.fillRect(cx - 14 + ox, tyPx - 8, 28, 9);
        ctx.fillRect(cx - 8 + ox, tyPx - 13, 16, 6);
        ctx.fillStyle = primary;
        ctx.fillRect(cx - 17 + ox, tyPx - 1, 33, 7);
        ctx.fillRect(cx - 13 + ox, tyPx - 8, 25, 8);
        ctx.fillRect(cx - 7 + ox, tyPx - 12, 13, 5);
        // Iconic large pale mushroom spots
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.fillRect(cx - 12 + ox, tyPx - 5, 5, 4);
        ctx.fillRect(cx + 5 + ox, tyPx - 7, 6, 4);
        ctx.fillRect(cx - 2 + ox, tyPx - 11, 5, 3);
        ctx.fillRect(cx + 10 + ox, tyPx + 1, 4, 3);
        slots = [[12, -6], [3, 0], [21, 0], [8, 4], [18, 4]];
        topGlintY = tyPx - 18;
      }

      // Glowing Ripe Fruit hanging on canopy (2..5): real mini block-sprite icons or gleaming Gear diamonds!
      const fruits = tree.fruitCount ?? computeFruitCount(tree.tx, tree.ty, tree.blockId);
      const blockFruitSprite = !isGearTree ? getBlockSprite(tree.blockId) : null;
      const fBob = Math.sin(this.elapsedTime * 4.2 + tree.tx) * 0.8;
      for (let i = 0; i < Math.min(fruits, slots.length); i++) {
        const [fx, fy] = slots[i];
        const drawX = Math.round(txPx + fx + ox);
        const drawY = Math.round(tyPx + fy + fBob);
        if (isGearTree) {
          // Gleaming golden-outlined Gear Seed crystal fruit
          ctx.fillStyle = '#08141C';
          ctx.fillRect(drawX - 1, drawY - 1, 9, 9);
          ctx.fillStyle = '#FACC15';
          ctx.fillRect(drawX, drawY, 7, 7);
          ctx.fillStyle = i % 2 === 0 ? primary : fruitColor;
          ctx.fillRect(drawX + 1, drawY + 1, 5, 5);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(drawX + 1, drawY + 1, 2, 2);
        } else if (blockFruitSprite) {
          // Crisp mini 7x7 actual block-sprite fruit framed with 1px dark outline
          ctx.fillStyle = '#08141C';
          ctx.fillRect(drawX - 1, drawY - 1, 9, 9);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(blockFruitSprite, drawX, drawY, 7, 7);
          ctx.fillStyle = 'rgba(255,255,255,0.65)';
          ctx.fillRect(drawX, drawY, 2, 1);
        } else {
          ctx.fillStyle = '#08141C';
          ctx.fillRect(drawX, drawY, 7, 7);
          ctx.fillStyle = i % 2 === 0 ? primary : fruitColor;
          ctx.fillRect(drawX + 1, drawY + 1, 5, 5);
          ctx.fillStyle = fruitColor;
          ctx.fillRect(drawX + 2, drawY + 2, 3, 3);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(drawX + 1, drawY + 1, 2, 1);
        }
      }

      // Golden / cyan harvest sparkle glint hovering on top
      const glint = Math.sin(this.elapsedTime * 5 + tree.tx * 1.4) * 1.5;
      ctx.fillStyle = isGearTree ? '#FEF08A' : tree.spliced ? '#7CE2F7' : '#FDE047';
      ctx.fillRect(cx - 2 + ox, topGlintY + glint, 4, 4);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cx - 1 + ox, topGlintY + 1 + glint, 2, 2);
    }

    // Progress bar for growing trees, or crisp floating tag when player stands close
    if (prog < 1) {
      ctx.fillStyle = 'rgba(8, 20, 28, 0.8)';
      ctx.fillRect(txPx + 3, tyPx - 7, TILE_SIZE - 6, 4);
      ctx.fillStyle = stage === 'sprout' ? '#34D399' : '#FBBF24';
      ctx.fillRect(txPx + 4, tyPx - 6, Math.max(1, Math.round((TILE_SIZE - 8) * prog)), 2);
    }
    if (this.phase === 'playing' && Math.hypot(playerCx - cx, playerCy - (tyPx + 12)) < TILE_SIZE * 1.85) {
      const displayName = parent?.seedOfWearable
        ? parent.name.replace(/ Seed$/, '') + ' Gear'
        : parent?.name ?? 'Tree';
      const label =
        stage === 'mature'
          ? `${displayName} · READY!`
          : `${displayName} (${formatRemainingGrowTime(tree, nowMs)})`;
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

        // 5. Magplant 5000 (#146 / #5638), Gaia's Beacon (#147), & Unstable Tesseract (#148): Magnetic Field Rings
        const collectorKind = getCollectorKind(fgId);
        if (collectorKind) {
          const machine = this.collectors.get(makeCollectorKey(tx, ty));
          const isPulling = Boolean(
            machine?.active &&
              (machine.itemBlockId !== null ||
                (collectorKind !== 'magplant' && machine.autoLockFirst))
          );
          if (isPulling) {
            const t = this.elapsedTime;
            const pulse = (Math.sin(t * 5 + tx * 0.5) + 1) * 0.5;
            const cx = px + TILE_SIZE * 0.5;
            const cy = py + TILE_SIZE * 0.5;
            const ringRad = 10 + pulse * 14;
            const ringRgb =
              collectorKind === 'gaia'
                ? '34, 197, 94'
                : collectorKind === 'tesseract'
                ? '168, 85, 247'
                : '16, 185, 129';
            ctx.beginPath();
            ctx.arc(cx, cy, ringRad, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(${ringRgb}, ${(0.42 * (1 - pulse)).toFixed(2)})`;
            ctx.lineWidth = 1.5;
            ctx.stroke();

            if (Math.sin(t * 12 + ty) > 0.4) {
              ctx.strokeStyle = collectorKind === 'tesseract' ? '#E9D5FF' : '#A7F3D0';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(px + 6, py + 4);
              ctx.lineTo(cx, py + 2 + Math.sin(t * 20) * 2);
              ctx.lineTo(px + 26, py + 4);
              ctx.stroke();
            }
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

    // 5. Display Box (#19) & Mannequin (#96, #145) floating showcased items
    if (this.displayBoxes.size > 0) {
      for (const box of this.displayBoxes.values()) {
        if (!box.itemBlockId) continue;
        const fgAt = this.world.fg[box.ty * this.world.width + box.tx];
        if (!isDisplayBoxBlock(fgAt)) continue;
        const itemDef = getBlock(box.itemBlockId);
        const sprite = getBlockSprite(box.itemBlockId);
        if (!itemDef || !sprite) continue;
        const rarityStyle = getItemRarityStyle(itemDef.rarity);
        const bx = (box.tx + 0.5) * TILE_SIZE;
        const by = (box.ty + 0.5) * TILE_SIZE;
        const bob = Math.sin(this.elapsedTime * 3.4 + box.tx * 0.7 + box.ty) * 1.8;

        // Soft rarity aura behind showcased item
        ctx.save();
        ctx.fillStyle = rarityStyle.glowColor;
        ctx.beginPath();
        ctx.arc(bx, by + bob, 11.5 + Math.sin(this.elapsedTime * 4 + box.tx) * 1.2, 0, Math.PI * 2);
        ctx.fill();

        // Crisp sprite centered inside display pedestal/glass
        ctx.drawImage(sprite, Math.round(bx - 9), Math.round(by - 9 + bob), 18, 18);

        // Sparkle glint on Rare+ showcased items
        if (itemDef.rarity > 25 && Math.sin(this.elapsedTime * 6 + box.tx * 2) > 0.45) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(Math.round(bx + 5), Math.round(by - 8 + bob), 2, 2);
        }
        ctx.restore();

        // Subtle name badge when standing close
        if (this.phase === 'playing' && Math.hypot(pCx - bx, pCy - by) < TILE_SIZE * 2.4) {
          const caption = box.itemCount > 1 ? `${itemDef.name} ×${box.itemCount}` : itemDef.name;
          ctx.font = '700 7.5px "Outfit", sans-serif';
          ctx.textAlign = 'center';
          const tw = Math.min(110, ctx.measureText(caption).width + 10);
          ctx.fillStyle = 'rgba(8, 22, 32, 0.88)';
          ctx.fillRect(bx - tw * 0.5, box.ty * TILE_SIZE - 13, tw, 12);
          ctx.strokeStyle = rarityStyle.borderColor;
          ctx.lineWidth = 0.9;
          ctx.strokeRect(bx - tw * 0.5, box.ty * TILE_SIZE - 13, tw, 12);
          ctx.fillStyle = rarityStyle.textColor;
          ctx.fillText(caption, bx, box.ty * TILE_SIZE - 4.5, 102);
        }
      }
    }

    // 6. Magplant 5000 & GAUT (Gaia / Tesseract) Live Filter Hologram & Stock Badge
    if (this.collectors.size > 0) {
      for (const machine of this.collectors.values()) {
        const fgAt = this.world.fg[machine.ty * this.world.width + machine.tx];
        if (getCollectorKind(fgAt) !== machine.kind) continue;
        const mx = (machine.tx + 0.5) * TILE_SIZE;
        const my = (machine.ty + 0.5) * TILE_SIZE;
        const isLinkedRemote = this.activeRemoteTileKey === machine.tileKey;
        const accent =
          machine.kind === 'gaia'
            ? '#22C55E'
            : machine.kind === 'tesseract'
            ? '#A855F7'
            : '#10B981';

        ctx.save();
        if (isLinkedRemote) {
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 1.6;
          ctx.strokeRect(machine.tx * TILE_SIZE + 1, machine.ty * TILE_SIZE + 1, TILE_SIZE - 2, TILE_SIZE - 2);
        }

        if (machine.itemBlockId) {
          const sprite = getBlockSprite(machine.itemBlockId);
          if (sprite) {
            ctx.fillStyle = machine.active ? 'rgba(6, 20, 30, 0.85)' : 'rgba(28, 25, 23, 0.82)';
            ctx.fillRect(Math.round(mx - 7), Math.round(my - 7), 14, 14);
            ctx.strokeStyle = machine.active ? accent : '#64748B';
            ctx.lineWidth = 1;
            ctx.strokeRect(Math.round(mx - 7), Math.round(my - 7), 14, 14);
            ctx.drawImage(sprite, Math.round(mx - 5.5), Math.round(my - 5.5), 11, 11);
          }

          const countStr =
            machine.itemCount >= 1000
              ? `${(machine.itemCount / 1000).toFixed(1)}k`
              : `x${machine.itemCount}`;
          ctx.font = '700 7px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          const tw = Math.max(18, ctx.measureText(countStr).width + 6);
          ctx.fillStyle = 'rgba(7, 22, 32, 0.9)';
          ctx.fillRect(mx - tw * 0.5, machine.ty * TILE_SIZE - 10, tw, 9);
          ctx.strokeStyle = isLinkedRemote ? '#38BDF8' : accent;
          ctx.lineWidth = 0.8;
          ctx.strokeRect(mx - tw * 0.5, machine.ty * TILE_SIZE - 10, tw, 9);
          ctx.fillStyle = machine.itemCount > 0 ? '#FEF08A' : '#FCA5A5';
          ctx.fillText(countStr, mx, machine.ty * TILE_SIZE - 3);
        } else if (this.phase === 'playing' && Math.hypot(pCx - mx, pCy - my) < TILE_SIZE * 2.8) {
          ctx.font = '700 7px "Outfit", sans-serif';
          ctx.textAlign = 'center';
          const hint =
            machine.kind === 'magplant'
              ? 'Wrench [E]: Isi Item'
              : machine.kind === 'gaia'
              ? 'GAUT Seed [E]'
              : 'GAUT Block [E]';
          const tw = Math.min(96, ctx.measureText(hint).width + 8);
          ctx.fillStyle = 'rgba(8, 22, 32, 0.85)';
          ctx.fillRect(mx - tw * 0.5, machine.ty * TILE_SIZE - 11, tw, 10);
          ctx.fillStyle = '#BAE6FD';
          ctx.fillText(hint, mx, machine.ty * TILE_SIZE - 3.5, 90);
        }
        ctx.restore();
      }
    }
  }

  private drawFishingOverlay(ctx: CanvasRenderingContext2D): void {
    if (this.isDead || this.phase !== 'playing') return;
    if (this.toolMode !== 'rod' && !this.isRodEquipped() && !this.activeFishing) return;

    const p = this.player;
    const hoverLift = this.getAuraHeroHoverY();
    const handX = p.x + p.w * 0.5 + p.facing * 7;
    const handY = p.y + p.h - 14 - hoverLift;
    const tipOffsetX = p.facing * 19;
    const biteShake =
      this.activeFishing?.state === 'bite' ? Math.sin(this.elapsedTime * 48) * 2.5 : 0;
    const idleSway = !this.activeFishing ? Math.sin(this.elapsedTime * 3.4) * 0.9 : 0;
    const tipX = handX + tipOffsetX;
    const tipY = handY - 15 + biteShake + idleSway;

    // Custom pixel-art styled Fishing Rod pole using exact RodPalette colors
    const rodVis = getActiveRodVisual(this.equippedGear);
    const pal = getRodPalette(rodVis.id);
    ctx.save();

    if (pal.glow) {
      ctx.strokeStyle = pal.glow;
      ctx.globalAlpha = 0.28 + 0.14 * Math.sin(this.elapsedTime * 10);
      ctx.lineWidth = 7.5;
      ctx.lineCap = 'square';
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Thick dark pixel-style outline
    ctx.strokeStyle = '#08141C';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'square';
    ctx.beginPath();
    ctx.moveTo(handX - p.facing * 2, handY + 1.5);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    // Cork/leather grip
    ctx.strokeStyle = pal.grip;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(handX - p.facing * 2, handY + 1.5);
    ctx.lineTo(handX + tipOffsetX * 0.22, handY - 3.2);
    ctx.stroke();

    // Main rod shaft
    ctx.strokeStyle = pal.shaftMain;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(handX + tipOffsetX * 0.22, handY - 3.2);
    ctx.lineTo(handX + tipOffsetX * 0.62, handY - 9.2 + (biteShake + idleSway) * 0.55);
    ctx.stroke();

    // Upper tapered highlight shaft
    ctx.strokeStyle = pal.shaftLight;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(handX + tipOffsetX * 0.62, handY - 9.2 + (biteShake + idleSway) * 0.55);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    // Mechanical spinning reel block beneath grip
    const reelX = Math.round(handX + p.facing * 3.5);
    const reelY = Math.round(handY + 0.5);
    ctx.fillStyle = '#08141C';
    ctx.fillRect(reelX - 2, reelY - 1, 5, 5);
    ctx.fillStyle = pal.reel;
    ctx.fillRect(reelX - 1, reelY, 3, 3);
    ctx.fillStyle = pal.reelHi;
    ctx.fillRect(reelX - 1, reelY, 1, 1);

    // Rod guide rings along shaft
    ctx.fillStyle = pal.shaftDark;
    ctx.fillRect(Math.round(handX + tipOffsetX * 0.48), Math.round(handY - 8.8), 2, 2);
    ctx.fillRect(Math.round(handX + tipOffsetX * 0.78), Math.round(handY - 13.4 + idleSway * 0.7), 2, 2);

    // Shimmering crystal tip on Gold / Mythic rods
    ctx.fillStyle = pal.tip;
    ctx.fillRect(Math.round(tipX - 1), Math.round(tipY - 1), 3, 3);
    if (pal.glow) {
      ctx.fillStyle = pal.reelHi;
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(this.elapsedTime * 12);
      ctx.fillRect(Math.round(tipX - 0.5), Math.round(tipY - 2.5), 1.5, 5.5);
      ctx.fillRect(Math.round(tipX - 2.5), Math.round(tipY - 0.5), 5.5, 1.5);
      ctx.globalAlpha = 1;
    }

    const f = this.activeFishing;
    if (f) {
      const bx = (f.tileX + 0.5) * TILE_SIZE + (f.state === 'bite' ? Math.sin(this.elapsedTime * 42) * 1.8 : 0);
      const bobDip =
        f.state === 'bite'
          ? 3.8 + Math.abs(Math.sin(this.elapsedTime * 24)) * 2.4
          : Math.sin(this.elapsedTime * 3.8) * 1.6;
      const by = (f.tileY + 0.34) * TILE_SIZE + bobDip;

      // Slack/taut curved fishing line
      const midX = (tipX + bx) * 0.5;
      const sag = f.state === 'bite' ? 1.5 : 10 + Math.sin(this.elapsedTime * 3) * 1.8;
      const midY = (tipY + by) * 0.5 + sag;
      ctx.strokeStyle = f.state === 'bite' ? '#FEF08A' : pal.line;
      ctx.lineWidth = f.state === 'bite' ? 1.4 : rodVis.id === 'rod_mythic' ? 1.25 : 0.95;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.quadraticCurveTo(midX, midY, bx, by - 3);
      ctx.stroke();

      // Custom palette pixel bobber
      ctx.fillStyle = '#08141C';
      ctx.fillRect(Math.round(bx - 4), Math.round(by - 4), 8, 8);
      ctx.fillStyle = pal.bobTop;
      ctx.fillRect(Math.round(bx - 3), Math.round(by - 3), 6, 3);
      ctx.fillStyle = pal.bobBot;
      ctx.fillRect(Math.round(bx - 3), Math.round(by), 6, 3);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(Math.round(bx - 2), Math.round(by - 2), 2, 1);

      // Dramatic bouncing '! TARIK !' prompt during bite window (zero emojis!)
      if (f.state === 'bite') {
        const isHigh = f.fish.rarity >= 75;
        const bounce = Math.abs(Math.sin(this.elapsedTime * 16)) * 5;
        const py = f.tileY * TILE_SIZE - 14 - bounce;
        const label = isHigh ? '!! TARIK !!' : '! TARIK !';
        ctx.font = '800 9px "Outfit", sans-serif';
        ctx.textAlign = 'center';
        const tw = ctx.measureText(label).width + 12;
        ctx.fillStyle = isHigh ? '#78350F' : '#082F49';
        ctx.fillRect(bx - tw * 0.5, py - 11, tw, 13);
        ctx.strokeStyle = isHigh ? '#FDE047' : '#38BDF8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx - tw * 0.5, py - 11, tw, 13);
        ctx.fillStyle = isHigh ? '#FEF08A' : '#FFFFFF';
        ctx.fillText(label, bx, py - 1.5);
      }
    } else {
      // Short dangling idle bobber hanging from rod tip when equipped and walking around!
      const swayX = Math.sin(this.elapsedTime * 3.6 + p.vx * 0.02) * 2.5 - p.vx * 0.02;
      const dX = tipX + swayX;
      const dY = tipY + 9;
      ctx.strokeStyle = pal.line;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(dX, dY);
      ctx.stroke();
      ctx.fillStyle = '#08141C';
      ctx.fillRect(Math.round(dX - 2.5), Math.round(dY - 2), 5, 5);
      ctx.fillStyle = pal.bobTop;
      ctx.fillRect(Math.round(dX - 1.5), Math.round(dY - 1), 3, 2);
      ctx.fillStyle = pal.bobBot;
      ctx.fillRect(Math.round(dX - 1.5), Math.round(dY + 1), 3, 1);
    }
    ctx.restore();
  }

  private getAuraHeroHoverY(): number {
    const a = this.auraFarming;
    if (!a || a.peakLife <= 0) return 0;
    if (a.tier !== 'epic' && a.tier !== 'legendary' && a.tier !== 'mythic') return 0;
    const peakRatio = a.peakLife / Math.max(0.01, a.maxPeakLife);
    const maxLift = a.tier === 'mythic' ? 11 : a.tier === 'legendary' ? 8.5 : 5;
    return Math.sin(Math.min(1, peakRatio * 1.4) * Math.PI * 0.5) * maxLift + Math.sin(this.elapsedTime * 9) * 1.5;
  }

  private drawAuraFarmingBehind(ctx: CanvasRenderingContext2D): void {
    // 1. Movement ghost afterimages (flex while running!)
    for (const img of this.afterimages) {
      const alpha = (img.life / img.maxLife) * 0.42;
      const cx = img.x + this.player.w * 0.5;
      const fy = img.y + this.player.h;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = img.color;
      ctx.fillRect(cx - 7, fy - 24, 14, 18);
      ctx.fillStyle = img.secondary;
      ctx.fillRect(cx - 8, fy - 36, 16, 14);
      ctx.restore();
    }

    const a = this.auraFarming;
    if (!a || this.isDead || this.phase !== 'playing') return;

    const p = this.player;
    const cx = p.x + p.w * 0.5;
    const footY = p.y + p.h;
    const t = this.elapsedTime;
    const fade = Math.min(1, a.life / 1.4);
    const peakRatio = a.peakLife / Math.max(0.01, a.maxPeakLife);
    const isMythic = a.tier === 'mythic';
    const isLeg = a.tier === 'legendary';
    const isHigh = isMythic || isLeg;
    const isEpicPlus = isHigh || a.tier === 'epic';

    ctx.save();

    // 2. Rotating Ground Magic Rune Circle beneath player feet
    if (a.tier !== 'common') {
      const rx = (isMythic ? 36 : isLeg ? 30 : isEpicPlus ? 24 : 18) * (1 + peakRatio * 0.25);
      const ry = rx * 0.32;
      ctx.save();
      ctx.translate(cx, footY + 1);
      ctx.globalAlpha = fade * (0.48 + peakRatio * 0.38);
      ctx.strokeStyle = a.glow;
      ctx.lineWidth = isHigh ? 2 : 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = a.primary;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating arcane tick notches & hex star spokes on ground ellipse
      const spokes = isMythic ? 8 : isLeg ? 6 : 4;
      for (let i = 0; i < spokes; i++) {
        const ang = t * (isMythic ? 2.6 : 1.8) + (i * Math.PI * 2) / spokes;
        const nx = Math.cos(ang) * rx;
        const ny = Math.sin(ang) * ry;
        const ix = Math.cos(ang + Math.PI * 0.5) * rx * 0.72;
        const iy = Math.sin(ang + Math.PI * 0.5) * ry * 0.72;
        ctx.fillStyle = i % 2 === 0 ? a.glow : a.secondary;
        ctx.fillRect(nx - 1.8, ny - 1.2, 3.6, 2.4);
        if (isHigh) {
          ctx.globalAlpha = fade * 0.32;
          ctx.beginPath();
          ctx.moveTo(nx, ny);
          ctx.lineTo(ix, iy);
          ctx.stroke();
          ctx.globalAlpha = fade * (0.48 + peakRatio * 0.38);
        }
      }
      ctx.restore();
    }

    // 3. Sky-piercing Volumetric Divine Light Pillar during peak eruption!
    if (peakRatio > 0.01 && a.tier !== 'common') {
      const baseW = isMythic ? 72 : isLeg ? 56 : isEpicPlus ? 40 : 26;
      const bw = baseW * (0.5 + 0.5 * Math.sin(peakRatio * Math.PI)) * (1 + Math.sin(t * 22) * 0.06);
      const pillarH = isHigh ? 340 : 240;
      const grad = ctx.createLinearGradient(cx, footY - pillarH, cx, footY + 8);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.35, a.primary);
      grad.addColorStop(0.75, a.secondary);
      grad.addColorStop(1, a.glow);
      ctx.globalAlpha = peakRatio * (isHigh ? 0.44 : 0.28);
      ctx.fillStyle = grad;
      ctx.fillRect(cx - bw * 0.5, footY - pillarH, bw, pillarH + 8);

      // Pulsing white divine inner core
      ctx.globalAlpha = peakRatio * (isHigh ? 0.68 : 0.4);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cx - bw * 0.14, footY - pillarH * 0.85, bw * 0.28, pillarH * 0.85 + 6);

      // Dual rising helix energy ribbons around the pillar for Legendary / Mythic!
      if (isHigh) {
        for (let strand = 0; strand < 2; strand++) {
          ctx.strokeStyle = strand === 0 ? a.glow : isMythic ? '#38BDF8' : '#FFFFFF';
          ctx.lineWidth = isMythic ? 2.6 : 2;
          ctx.globalAlpha = peakRatio * 0.72;
          ctx.beginPath();
          for (let step = 0; step <= 26; step++) {
            const frac = step / 26;
            const sy = footY - frac * (pillarH * 0.78);
            const sx = cx + Math.sin(frac * 10 - t * 11 + strand * Math.PI) * (bw * 0.42);
            if (step === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          }
          ctx.stroke();
        }
      }
    }

    // 4. Rising Layered Super-Saiyan / Aura-Farming Energy Flame Wisps around avatar!
    const wispCount = isMythic ? 12 : isLeg ? 9 : isEpicPlus ? 6 : a.tier === 'rare' ? 4 : 3;
    const hoverLift = this.getAuraHeroHoverY();
    const auraBaseY = footY - hoverLift + 2;
    const radialGlowR = (isMythic ? 34 : isLeg ? 29 : 22) + Math.sin(t * 14) * 3;
    const rg = ctx.createRadialGradient(cx, auraBaseY - 18, 2, cx, auraBaseY - 18, radialGlowR);
    rg.addColorStop(0, a.glow);
    rg.addColorStop(0.55, a.primary);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = fade * (0.28 + peakRatio * 0.26);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(cx, auraBaseY - 18, radialGlowR, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < wispCount; i++) {
      const spread = (i / Math.max(1, wispCount - 1) - 0.5) * (isHigh ? 34 : 24);
      const wave = Math.sin(t * (10 + (i % 4) * 2.5) + i * 1.9);
      const flameH = (isMythic ? 44 : isLeg ? 38 : isEpicPlus ? 30 : 22) * (0.7 + 0.35 * Math.abs(wave)) * (1 + peakRatio * 0.28);
      const flameW = isHigh ? 6.5 : 5;
      const fx = cx + spread + wave * 2.2;
      const col =
        isMythic && i % 3 === 0
          ? '#38BDF8'
          : i % 2 === 0
          ? a.primary
          : a.secondary;

      ctx.globalAlpha = fade * (0.34 + 0.22 * Math.abs(wave) + peakRatio * 0.16);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(fx - flameW, auraBaseY);
      ctx.quadraticCurveTo(fx - flameW * 0.35, auraBaseY - flameH * 0.6, fx + wave * 2.4, auraBaseY - flameH);
      ctx.quadraticCurveTo(fx + flameW * 0.35, auraBaseY - flameH * 0.6, fx + flameW, auraBaseY);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  private drawAuraFarmingFront(ctx: CanvasRenderingContext2D): void {
    const a = this.auraFarming;
    if (!a || this.isDead || this.phase !== 'playing') return;
    if (a.tier === 'common' || a.tier === 'uncommon') return;

    const p = this.player;
    const cx = p.x + p.w * 0.5;
    const hoverLift = this.getAuraHeroHoverY();
    const cy = p.y + p.h * 0.5 - hoverLift;
    const t = this.elapsedTime;
    const fade = Math.min(1, a.life / 1.4);
    const isMythic = a.tier === 'mythic';
    const isLeg = a.tier === 'legendary';
    const isHigh = isMythic || isLeg;

    ctx.save();

    // Orbiting 3D-elliptical glowing crystal diamond shards
    const shardCount = isMythic ? 8 : isLeg ? 6 : a.tier === 'epic' ? 4 : 3;
    const orbitRx = isMythic ? 27 : isLeg ? 24 : 20;
    const orbitRy = 9;
    for (let i = 0; i < shardCount; i++) {
      const ang = t * (isMythic ? 3.8 : 2.9) + (i * Math.PI * 2) / shardCount;
      const depth = Math.sin(ang); // > 0 in front
      const sx = cx + Math.cos(ang) * orbitRx;
      const sy = cy + depth * orbitRy + Math.sin(t * 5 + i) * 3.5;
      const sz = (isHigh ? 4.2 : 3.2) * (0.78 + depth * 0.25);
      ctx.globalAlpha = fade * (depth > 0 ? 0.92 : 0.42);
      ctx.fillStyle = isMythic && i % 2 === 0 ? '#38BDF8' : i % 2 === 0 ? a.glow : a.secondary;
      ctx.beginPath();
      ctx.moveTo(sx, sy - sz * 1.4);
      ctx.lineTo(sx + sz, sy);
      ctx.lineTo(sx, sy + sz * 1.4);
      ctx.lineTo(sx - sz, sy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(sx - 0.8, sy - 0.8, 1.6, 1.6);
    }

    // Crackling mini electric arcs dancing around body for Epic / Legendary / Mythic!
    if (isHigh || a.tier === 'epic') {
      const arcCount = isMythic ? 4 : isLeg ? 3 : 2;
      const seed = Math.floor(t * 20);
      ctx.lineWidth = isMythic ? 1.5 : 1.2;
      ctx.globalAlpha = fade * (0.55 + (a.peakLife > 0 ? 0.35 : 0));
      for (let i = 0; i < arcCount; i++) {
        const h1 = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
        const r1 = h1 - Math.floor(h1);
        const h2 = Math.sin(seed * 39.346 + i * 11.135) * 24634.6345;
        const r2 = h2 - Math.floor(h2);
        const ax = cx + (r1 - 0.5) * 30;
        const ay = cy + (r2 - 0.5) * 28;
        ctx.strokeStyle = isMythic && i % 2 === 0 ? '#38BDF8' : a.glow;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax + (r2 - 0.5) * 14, ay - 6);
        ctx.lineTo(ax + (r1 - 0.5) * 16, ay - 13);
        ctx.stroke();
      }
    }

    // Glowing heroic eyes flare during peak aura farming
    if (a.peakLife > 0 && isHigh) {
      const eyeX = cx + p.facing * 4;
      const eyeY = p.y + p.h - 25 - hoverLift;
      const flare = (a.peakLife / Math.max(0.01, a.maxPeakLife)) * 11;
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(eyeX - flare * 0.6, eyeY - 0.8, flare * 1.2, 1.6);
      ctx.fillStyle = a.glow;
      ctx.fillRect(eyeX - flare, eyeY - 0.5, flare * 2, 1);
    }

    ctx.restore();
  }

  private drawWaterGeysers(ctx: CanvasRenderingContext2D): void {
    for (const g of this.waterGeysers) {
      const alpha = Math.max(0, Math.min(1, (g.life / g.maxLife) * 1.3));
      ctx.save();
      ctx.globalAlpha = alpha * 0.82;
      const grad = ctx.createLinearGradient(g.x, g.y - g.height, g.x, g.y);
      grad.addColorStop(0, g.foamColor);
      grad.addColorStop(0.35, g.color);
      grad.addColorStop(1, 'rgba(14, 165, 233, 0.25)');
      ctx.fillStyle = grad;
      const w = g.width * (0.45 + 0.55 * (g.height / Math.max(1, g.maxHeight)));
      ctx.fillRect(Math.round(g.x - w * 0.5), Math.round(g.y - g.height), Math.round(w), Math.round(g.height));

      // Crisp pixel foam crown erupting at top of geyser
      ctx.globalAlpha = alpha * 0.95;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(Math.round(g.x - w * 0.72), Math.round(g.y - g.height - 4), Math.round(w * 1.44), 6);
      ctx.fillStyle = g.foamColor;
      ctx.fillRect(Math.round(g.x - w * 0.9), Math.round(g.y - g.height + 1), Math.round(w * 0.35), 4);
      ctx.fillRect(Math.round(g.x + w * 0.55), Math.round(g.y - g.height + 1), Math.round(w * 0.35), 4);
      ctx.restore();
    }
  }

  private drawLightningBolts(ctx: CanvasRenderingContext2D): void {
    for (const b of this.lightningBolts) {
      if (b.delay > 0) continue;
      const alpha = Math.max(0, b.life / b.maxLife);
      const flicker = Math.sin(this.elapsedTime * 90) > -0.35 ? 1 : 0.45;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Outer radiant glow pass
      ctx.globalAlpha = alpha * 0.65 * flicker;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.width * 2.8 * alpha;
      ctx.beginPath();
      b.points.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();

      // Secondary colored bolt + branches
      ctx.globalAlpha = alpha * 0.92 * flicker;
      ctx.lineWidth = Math.max(1.2, b.width * alpha);
      ctx.stroke();
      for (const br of b.branches) {
        ctx.lineWidth = Math.max(0.8, b.width * 0.55 * alpha);
        ctx.beginPath();
        br.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
        ctx.stroke();
      }

      // White-hot plasma inner core
      ctx.strokeStyle = b.core;
      ctx.lineWidth = Math.max(0.9, b.width * 0.45 * alpha);
      ctx.beginPath();
      b.points.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();

      ctx.restore();
    }
  }

  private drawLeapingFishes(ctx: CanvasRenderingContext2D): void {
    const pCx = this.player.x + this.player.w * 0.5;
    const pCy = this.player.y + this.player.h * 0.4 - this.getAuraHeroHoverY();
    const tNow = this.elapsedTime;

    for (const lf of this.leapingFishes) {
      let fx = lf.apexX;
      let fy = lf.apexY;
      let sc = lf.targetScale;
      let rot = 0;
      let hoverAlpha = 0;
      let tailWag = Math.sin(tNow * 24);

      if (lf.elapsed < lf.launchDur) {
        const t = lf.elapsed / lf.launchDur;
        const eased = 1 - Math.pow(1 - t, 2.6);
        fx = lf.startX + (lf.apexX - lf.startX) * t;
        fy = lf.startY + (lf.apexY - lf.startY) * eased - Math.sin(t * Math.PI) * 18;
        sc = lf.targetScale * (0.55 + 0.65 * eased);
        rot = (1 - t) * -0.55 * lf.facing;
        hoverAlpha = t * 0.65;
        tailWag = Math.sin(tNow * 38);
      } else if (lf.elapsed < lf.launchDur + lf.hoverDur) {
        const ht = lf.elapsed - lf.launchDur;
        fx = lf.apexX;
        fy = lf.apexY + Math.sin(ht * 6.5) * 4;
        const pop = ht < 0.14 ? 1 + Math.sin((ht / 0.14) * Math.PI) * 0.24 : 1;
        sc = lf.targetScale * pop;
        rot = Math.sin(ht * 4.2) * 0.08;
        hoverAlpha = 1;
        tailWag = Math.sin(tNow * 20);
      } else {
        const at = Math.min(1, (lf.elapsed - lf.launchDur - lf.hoverDur) / Math.max(0.01, lf.absorbDur));
        const eased = at * at;
        fx = lf.apexX + (pCx - lf.apexX) * eased;
        fy = lf.apexY + (pCy - lf.apexY) * eased;
        sc = lf.targetScale * (1 - eased * 0.72);
        rot = Math.atan2(pCy - lf.apexY, pCx - lf.apexX) * 0.25;
        hoverAlpha = Math.max(0, 1 - at * 1.4);
      }

      const isMythic = lf.tier === 'mythic';
      const isLeg = lf.tier === 'legendary';
      const isHigh = isMythic || isLeg;

      ctx.save();
      ctx.translate(fx, fy);

      // Rotating volumetric god-rays behind the showcased fish!
      if (hoverAlpha > 0.05 && lf.tier !== 'common') {
        const rayCount = isMythic ? 14 : isLeg ? 10 : lf.tier === 'epic' ? 8 : 6;
        const rayLen = (isMythic ? 58 : isLeg ? 48 : 34) * (0.85 + 0.15 * Math.sin(tNow * 8));
        ctx.save();
        ctx.rotate(tNow * (isMythic ? 1.5 : 1.0));
        for (let r = 0; r < rayCount; r++) {
          const ang = (r * Math.PI * 2) / rayCount;
          ctx.globalAlpha = hoverAlpha * (r % 2 === 0 ? (isHigh ? 0.42 : 0.26) : 0.18);
          ctx.fillStyle = isMythic && r % 3 === 0 ? '#38BDF8' : r % 2 === 0 ? lf.glow : lf.color;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(ang - 0.12) * rayLen, Math.sin(ang - 0.12) * rayLen);
          ctx.lineTo(Math.cos(ang + 0.12) * rayLen, Math.sin(ang + 0.12) * rayLen);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // Pulsing radiant halo rings behind fish
        const haloR = (14 + lf.targetScale * 6) * (0.95 + 0.08 * Math.sin(tNow * 10));
        ctx.globalAlpha = hoverAlpha * (isHigh ? 0.8 : 0.5);
        ctx.strokeStyle = lf.glow;
        ctx.lineWidth = isHigh ? 2.4 : 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, haloR, 0, Math.PI * 2);
        ctx.stroke();

        // Orbiting diamond sparkles around showcased fish
        if (isHigh || lf.tier === 'epic') {
          const dCount = isMythic ? 6 : 4;
          for (let d = 0; d < dCount; d++) {
            const da = -tNow * 3.2 + (d * Math.PI * 2) / dCount;
            const dx = Math.cos(da) * (haloR + 5);
            const dy = Math.sin(da) * (haloR + 5);
            ctx.fillStyle = d % 2 === 0 ? '#FFFFFF' : lf.glow;
            ctx.fillRect(dx - 2, dy - 2, 4, 4);
          }
        }
      }

      // Draw actual crisp custom pixel-art fish!
      ctx.save();
      ctx.rotate(rot);
      drawPixelFish(ctx, lf.fishId, 0, 0, sc, tailWag, lf.facing, tNow);
      ctx.restore();

      // Floating pixel nameplate badge directly above showcased fish during hover
      if (hoverAlpha > 0.35) {
        const badgeY = -(12 * sc) - 10;
        ctx.globalAlpha = hoverAlpha;
        ctx.font = '800 8.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        const tw = ctx.measureText(lf.label).width + 10;
        ctx.fillStyle = isMythic ? 'rgba(80, 7, 36, 0.92)' : isLeg ? 'rgba(69, 26, 3, 0.92)' : 'rgba(7, 25, 36, 0.88)';
        ctx.fillRect(-tw * 0.5, badgeY - 10, tw, 12);
        ctx.strokeStyle = lf.glow;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-tw * 0.5, badgeY - 10, tw, 12);
        ctx.fillStyle = '#FFFBEB';
        ctx.fillText(lf.label, 0, badgeY - 1.5);
      }

      ctx.restore();
    }
  }

  private drawAuraScreenOverlay(ctx: CanvasRenderingContext2D): void {
    const a = this.auraFarming;
    if (!a || a.peakLife <= 0 || a.vignetteMax <= 0.05) return;
    const peakRatio = a.peakLife / Math.max(0.01, a.maxPeakLife);
    const strength = Math.sin(Math.min(1, peakRatio * 1.25) * Math.PI * 0.5);
    const vigAlpha = a.vignetteMax * strength * (this.vfxQuality === 'low' ? 0.55 : 1);

    ctx.save();
    // 1. Dark dramatic contrast radial vignette framing the action
    const cx = this.viewW * 0.5;
    const cy = this.viewH * 0.5;
    const innerR = Math.min(this.viewW, this.viewH) * 0.28;
    const outerR = Math.hypot(cx, cy) * 1.05;
    const rg = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
    rg.addColorStop(0, 'rgba(0,0,0,0)');
    rg.addColorStop(0.65, `rgba(6, 10, 22, ${(vigAlpha * 0.45).toFixed(3)})`);
    rg.addColorStop(1, `rgba(4, 6, 18, ${vigAlpha.toFixed(3)})`);
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // 2. Radial anime impact speed-lines for Epic / Legendary / Mythic!
    if (this.vfxQuality !== 'low' && (a.tier === 'epic' || a.tier === 'legendary' || a.tier === 'mythic')) {
      const lineCount = a.tier === 'mythic' ? 38 : a.tier === 'legendary' ? 28 : 18;
      const pulse = Math.floor(this.elapsedTime * 18);
      for (let i = 0; i < lineCount; i++) {
        const ang = (i * Math.PI * 2) / lineCount + Math.sin(pulse + i * 3.1) * 0.03;
        const inner = Math.min(this.viewW, this.viewH) * (0.36 + ((i * 19 + pulse * 7) % 10) * 0.02);
        const outer = outerR + 20;
        ctx.strokeStyle =
          a.tier === 'mythic' && i % 3 === 0
            ? '#38BDF8'
            : i % 2 === 0
            ? a.glow
            : a.primary;
        ctx.globalAlpha = strength * (a.tier === 'mythic' ? 0.28 : 0.2);
        ctx.lineWidth = i % 4 === 0 ? 3 : 1.5;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
        ctx.lineTo(cx + Math.cos(ang) * outer, cy + Math.sin(ang) * outer);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    const cx = p.x + p.w * 0.5;
    const footY = p.y + p.h;
    const roleMeta = ROLE_META[p.role];

    // While dead, show rising ghostly soul wisps instead of avatar body
    if (this.isDead) {
      const floatUp = (1.9 - this.respawnTimer) * 14;
      ctx.save();
      ctx.globalAlpha = Math.max(0.15, Math.min(0.85, this.respawnTimer / 1.9));
      ctx.fillStyle = '#FECACA';
      ctx.beginPath();
      ctx.arc(cx, footY - 16 - floatUp, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#08141C';
      ctx.fillRect(cx - 3, footY - 18 - floatUp, 2, 2);
      ctx.fillRect(cx + 1, footY - 18 - floatUp, 2, 2);
      ctx.restore();
      return;
    }

    // Brief respawn invulnerability shimmer bubble
    if (this.respawnShieldTimer > 0) {
      const pulse = 0.25 + 0.14 * Math.sin(this.elapsedTime * 16);
      ctx.save();
      ctx.strokeStyle = `rgba(103, 232, 249, ${(pulse + 0.3).toFixed(2)})`;
      ctx.fillStyle = `rgba(56, 189, 248, ${(pulse * 0.55).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(cx, footY - 16, 16, 21, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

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
    const heroHoverY = this.getAuraHeroHoverY();
    // Compute 360-degree directional punch kinematics in local facing space
    const punchPhase = p.punchTimer > 0 ? Math.sin((p.punchTimer / 0.18) * Math.PI) : 0;
    const worldPunchDx = Math.cos(p.punchAngle);
    const worldPunchDy = Math.sin(p.punchAngle);
    const localPunchDx = Math.max(0.25, worldPunchDx * p.facing);
    const localPunchDy = Math.max(-0.92, Math.min(0.92, worldPunchDy));
    const punchLungeX = punchPhase * localPunchDx * 1.6 * p.facing;
    const punchLeanRot = punchPhase * (0.065 + localPunchDy * 0.04) * p.facing;

    ctx.translate(cx + emoteOffsetX + punchLungeX, footY - emoteHopY - heroHoverY);
    if (emote === 'dance') {
      ctx.rotate(Math.sin(this.elapsedTime * 11) * 0.08);
    } else if (emote === 'sleep') {
      ctx.rotate(0.06);
    } else if (punchPhase > 0) {
      ctx.rotate(punchLeanRot);
    }
    ctx.scale(p.scaleX * p.facing, p.scaleY);

    const isAirborne = !p.grounded && !this.modFlags.fly;
    const idleBreath =
      p.grounded && Math.abs(p.vx) <= 8 && punchPhase <= 0
        ? Math.sin(this.elapsedTime * 3.1) * 0.55
        : 0;
    const walkBob =
      p.grounded && Math.abs(p.vx) > 8
        ? Math.abs(Math.sin(p.walkDist * 0.14)) * 2.2
        : idleBreath;
    const legSwing =
      emote === 'dance'
        ? Math.sin(this.elapsedTime * 11) * 4
        : isAirborne
        ? 2.4
        : p.grounded && Math.abs(p.vx) > 8
        ? Math.sin(p.walkDist * 0.14) * 3.5
        : punchPhase * 1.4;
    const isHurt = p.hurtTimer > 0 && Math.floor(p.hurtTimer * 24) % 2 === 0;

    const backItem = getWearable(this.equippedGear.back);
    const shirtItem = getWearable(this.equippedGear.shirt);
    const shoesItem = getWearable(this.equippedGear.shoes);
    const hairItem = getWearable(this.equippedGear.hair);
    const hatItem = getWearable(this.equippedGear.hat);
    const ancesItem = getWearable(this.equippedGear.ances);

    // Resolve back wing (V3.7 wearables take precedence over legacy avatarAccessory)
    const activeBackId =
      backItem?.id ??
      (this.avatarAccessory === 'angel_wings'
        ? 'wing_angel'
        : this.avatarAccessory === 'gold_wings'
        ? 'wing_gold'
        : this.avatarAccessory === 'emerald_halo'
        ? 'wing_halo'
        : undefined);

    // 1. Floating Ancestral Companion (Ances) behind upper shoulder
    if (ancesItem) {
      const aBob = Math.sin(this.elapsedTime * 3.8) * 3.2;
      const aSway = Math.cos(this.elapsedTime * 2.4) * 1.6;
      const ax = -18 + aSway;
      const ay = -30 - walkBob + aBob;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.globalAlpha = 0.28 + 0.12 * Math.sin(this.elapsedTime * 6);
      ctx.fillStyle = ancesItem.glowColor;
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      if (ancesItem.id === 'ances_tesseract') {
        ctx.rotate(this.elapsedTime * 1.4);
        ctx.fillStyle = ancesItem.primaryColor;
        ctx.strokeStyle = ancesItem.secondaryColor;
        ctx.lineWidth = 1.2;
        ctx.fillRect(-5, -5, 10, 10);
        ctx.strokeRect(-5, -5, 10, 10);
        ctx.rotate(this.elapsedTime * 1.6);
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(-2.5, -2.5, 5, 5);
        // Orbiting dimension shards
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(7, -1, 2, 2);
        ctx.fillStyle = '#F472B6';
        ctx.fillRect(-9, -1, 2, 2);
      } else if (ancesItem.id === 'ances_lens') {
        ctx.strokeStyle = ancesItem.secondaryColor;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = ancesItem.primaryColor;
        ctx.beginPath();
        ctx.ellipse(0, 0, 5.5, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FEF9C3';
        ctx.beginPath();
        ctx.arc(0, 0, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#78350F';
        ctx.fillRect(-0.8, -0.8, 1.6, 1.6);
      } else if (ancesItem.id === 'ances_totem') {
        ctx.fillStyle = '#0A1620';
        ctx.beginPath();
        ctx.moveTo(0, -7);
        ctx.lineTo(5.5, 0);
        ctx.lineTo(0, 7);
        ctx.lineTo(-5.5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = ancesItem.primaryColor;
        ctx.beginPath();
        ctx.moveTo(0, -5.5);
        ctx.lineTo(4.2, 0);
        ctx.lineTo(0, 5.5);
        ctx.lineTo(-4.2, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = ancesItem.secondaryColor;
        ctx.fillRect(-1.5, -2.5, 3, 5);
      } else {
        // Ancestral Seed of Life (emerald orb + sprout leaves)
        ctx.fillStyle = '#064E3B';
        ctx.beginPath();
        ctx.arc(0, 1, 5.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = ancesItem.primaryColor;
        ctx.beginPath();
        ctx.arc(0, 1, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = ancesItem.secondaryColor;
        ctx.fillRect(-2, -1, 2, 2);
        ctx.fillRect(0, -6, 3, 3);
        ctx.fillStyle = ancesItem.glowColor;
        ctx.fillRect(-3, -5, 3, 2);
      }
      ctx.restore();
    }

    // 2. Back Accessory / Wings (7 distinct styles!)
    if (activeBackId && activeBackId !== 'wing_halo') {
      const flap = Math.sin(this.elapsedTime * (p.grounded ? 3.8 : 15)) * (p.grounded ? 1.6 : 3.6);
      const wy = -23 - walkBob + flap;
      if (activeBackId === 'wing_rainbow') {
        const bands = ['#EF4444', '#F59E0B', '#22C55E', '#38BDF8', '#A855F7'];
        ctx.fillStyle = '#0A1620';
        ctx.fillRect(-22, wy - 1, 15, 14);
        bands.forEach((col, idx) => {
          ctx.fillStyle = col;
          ctx.fillRect(-21 + idx * 0.6, wy + idx * 2.4, 13 - idx * 0.8, 2.4);
        });
      } else if (activeBackId === 'wing_demon') {
        ctx.fillStyle = '#0A1620';
        ctx.fillRect(-21, wy - 2, 14, 13);
        ctx.fillStyle = '#7E22CE';
        ctx.fillRect(-20, wy - 1, 12, 9);
        ctx.fillStyle = '#DC2626';
        ctx.fillRect(-20, wy - 2, 11, 2.5);
        ctx.fillStyle = '#0A1620';
        ctx.fillRect(-18, wy + 7, 3, 3);
        ctx.fillRect(-13, wy + 7, 3, 3);
      } else if (activeBackId === 'wing_phoenix') {
        const flicker = Math.sin(this.elapsedTime * 22) * 1.4;
        ctx.fillStyle = '#7C2D12';
        ctx.fillRect(-22, wy - 2 + flicker * 0.5, 15, 14);
        ctx.fillStyle = '#F97316';
        ctx.fillRect(-21, wy - 1, 13, 10);
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(-19, wy, 10, 5);
        ctx.fillRect(-22, wy + 2 - flicker, 4, 3);
      } else if (activeBackId === 'wing_dragon') {
        ctx.fillStyle = '#083344';
        ctx.fillRect(-22, wy - 2, 15, 13);
        ctx.fillStyle = '#06B6D4';
        ctx.fillRect(-21, wy - 1, 13, 9);
        ctx.fillStyle = '#E0F2FE';
        ctx.fillRect(-20, wy - 1, 10, 3);
        ctx.fillRect(-22, wy + 4, 4, 3);
      } else {
        const isGold = activeBackId === 'wing_gold';
        ctx.fillStyle = '#0A1620';
        ctx.fillRect(-19, wy + 1, 12, 11);
        ctx.fillStyle = isGold ? '#F59E0B' : '#E2E8F0';
        ctx.fillRect(-18, wy + 2, 10, 9);
        ctx.fillStyle = isGold ? '#FEF08A' : '#FFFFFF';
        ctx.fillRect(-17, wy + 3, 8, 4);
        ctx.fillStyle = isGold ? '#D97706' : '#CBD5E1';
        ctx.fillRect(-16, wy + 10, 6, 3);
      }
    }

    // 3. Legs / Equipped Shoes (with classic Growtopia airborne jump tuck!)
    const shoeBase = shoesItem?.primaryColor ?? '#334155';
    const shoeSole = shoesItem?.secondaryColor ?? '#0F172A';
    const backFootLift = isAirborne ? (p.vy < 0 ? -1.8 : -1.0) : 0;
    const frontFootLift = isAirborne ? (p.vy < 0 ? -0.6 : -1.6) : 0;
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-7 + legSwing, -6 + backFootLift, 6, 6);
    ctx.fillRect(1 - legSwing, -6 + frontFootLift, 6, 6);
    ctx.fillStyle = shoeBase;
    ctx.fillRect(-6 + legSwing, -5 + backFootLift, 4, 3);
    ctx.fillRect(2 - legSwing, -5 + frontFootLift, 4, 3);
    ctx.fillStyle = shoeSole;
    ctx.fillRect(-6 + legSwing, -2 + backFootLift, 4, 1.6);
    ctx.fillRect(2 - legSwing, -2 + frontFootLift, 4, 1.6);
    if (shoesItem?.id === 'shoes_angel' || shoesItem?.id === 'shoes_flame') {
      ctx.fillStyle = shoesItem.secondaryColor;
      ctx.fillRect(-8 + legSwing, -5 + backFootLift, 2, 2);
      ctx.fillRect(0 - legSwing, -5 + frontFootLift, 2, 2);
    }

    // 3.5 Detached classic Growtopia back hand (alternates forward jab on punchHandAlt!)
    const useAltBackPunch = punchPhase > 0 && this.punchHandAlt;
    const backHandReach = useAltBackPunch ? punchPhase * 17.5 : 0;
    const backHandX = useAltBackPunch
      ? -2 + localPunchDx * backHandReach
      : -13 - legSwing * 0.7 + punchPhase * -3.6;
    const backHandY = useAltBackPunch
      ? -14 - walkBob + localPunchDy * (punchPhase * 12)
      : -15 - walkBob + punchPhase * -localPunchDy * 2.2 + (isAirborne ? -2.2 : 0);
    const backFistGrow = useAltBackPunch && punchPhase > 0.5 ? 1 : 0;
    ctx.fillStyle = '#0A1620';
    ctx.fillRect(backHandX, backHandY - backFistGrow * 0.5, 6 + backFistGrow, 5 + backFistGrow);
    ctx.fillStyle = isHurt ? '#FEE2E2' : useAltBackPunch ? '#F8CFA6' : '#E7B48B';
    ctx.fillRect(backHandX + 1, backHandY + 1 - backFistGrow * 0.5, 4 + backFistGrow, 3 + backFistGrow);
    ctx.fillStyle = 'rgba(130, 72, 38, 0.38)';
    ctx.fillRect(backHandX + 3 + backFistGrow, backHandY + 2 - backFistGrow * 0.5, 1, 2);

    // 4. Body / Equipped Shirt or Armor (classic Growtopia shirt collar + shorts waist band)
    ctx.fillStyle = '#0A1620';
    ctx.fillRect(-9, -18 - walkBob, 18, 13);
    const bodyFill = isHurt
      ? '#FCA5A5'
      : shirtItem && shirtItem.id !== 'shirt_classic'
      ? shirtItem.primaryColor
      : p.avatarColor;
    ctx.fillStyle = bodyFill;
    ctx.fillRect(-7, -16 - walkBob, 14, 10);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(-7, -16 - walkBob, 14, 2);
    // Classic white V-collar hint right under chin
    ctx.fillStyle = 'rgba(255, 248, 232, 0.72)';
    ctx.fillRect(-2, -16 - walkBob, 5, 1.5);
    ctx.fillRect(-1, -14.8 - walkBob, 3, 1);
    // Shirt detail / belt accent
    if (shirtItem?.id === 'shirt_nebula') {
      ctx.fillStyle = '#F472B6';
      ctx.fillRect(-7, -9 - walkBob, 14, 2);
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(-4, -14 - walkBob, 1.5, 1.5);
      ctx.fillStyle = '#E0F2FE';
      ctx.fillRect(3, -13 - walkBob, 1.5, 1.5);
    } else if (shirtItem?.id === 'shirt_royal') {
      ctx.fillStyle = '#FEF3C7';
      ctx.fillRect(-6, -15 - walkBob, 12, 2);
      ctx.fillRect(-2, -15 - walkBob, 4, 8);
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(-1, -13 - walkBob, 2, 2);
    } else if (shirtItem?.id === 'shirt_ninja') {
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-7, -10 - walkBob, 14, 2.2);
      ctx.fillRect(-4, -15 - walkBob, 2, 5);
    } else if (shirtItem?.id === 'shirt_emerald') {
      ctx.fillStyle = '#FDE68A';
      ctx.fillRect(-7, -9 - walkBob, 14, 2);
      ctx.fillRect(-1, -16 - walkBob, 2, 7);
    } else {
      ctx.fillStyle = roleMeta.color;
      ctx.fillRect(-7, -9 - walkBob, 14, 2);
    }
    // Classic Growtopia shorts waist band at lower torso
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(-7, -7.2 - walkBob, 14, 1.4);

    // 5. Head (authentic bigger rounded-pixel Growtopia 22x16 head with clipped corners & pixel ear)
    ctx.fillStyle = '#0A1620';
    ctx.fillRect(-10, -32 - walkBob, 20, 16);
    ctx.fillRect(-11, -31 - walkBob, 22, 14);
    const skinTone = isHurt
      ? '#FEE2E2'
      : emote === 'mad' || emote === 'furious'
      ? '#FCA5A5'
      : '#F8CFA6';
    ctx.fillStyle = skinTone;
    ctx.fillRect(-9, -30 - walkBob, 18, 12.8);
    // Subtle clipped-corner pixel ear on back side of head
    ctx.fillStyle = '#0A1620';
    ctx.fillRect(-12, -25 - walkBob, 2, 4);
    ctx.fillStyle = isHurt ? '#FEE2E2' : '#E7B48B';
    ctx.fillRect(-11, -24 - walkBob, 1.5, 2.5);
    if (!isHurt) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fillRect(-9, -30 - walkBob, 18, 2);
      ctx.fillStyle = 'rgba(180, 110, 68, 0.24)';
      ctx.fillRect(-9, -18.8 - walkBob, 18, 1.6);
      // Warm classic rosy pixel cheeks
      ctx.fillStyle = 'rgba(244, 114, 114, 0.28)';
      ctx.fillRect(-4, -20.8 - walkBob, 2.2, 1.4);
      ctx.fillRect(6.5, -20.8 - walkBob, 2.2, 1.4);
    }

    // 6. Hair Style (6 distinct styles)
    const hairMain = hairItem?.primaryColor ?? '#2B1D14';
    const hairHi = hairItem?.secondaryColor ?? '#443023';
    if (hairItem?.id === 'hair_sakura') {
      ctx.fillStyle = hairMain;
      ctx.fillRect(-10, -32 - walkBob, 20, 6);
      ctx.fillRect(-11, -29 - walkBob, 4, 11);
      ctx.fillRect(7, -29 - walkBob, 3, 7);
      ctx.fillStyle = hairHi;
      ctx.fillRect(-6, -31 - walkBob, 10, 2);
    } else if (hairItem?.id === 'hair_gold') {
      ctx.fillStyle = hairMain;
      ctx.fillRect(-10, -33 - walkBob, 20, 6);
      ctx.fillRect(-12, -29 - walkBob, 5, 14);
      ctx.fillStyle = hairHi;
      ctx.fillRect(-8, -32 - walkBob, 12, 2);
    } else if (hairItem?.id === 'hair_frost') {
      ctx.fillStyle = hairMain;
      ctx.fillRect(-9, -33 - walkBob, 18, 5);
      ctx.fillRect(-7, -36 - walkBob, 4, 4);
      ctx.fillRect(-1, -38 - walkBob, 4, 6);
      ctx.fillRect(5, -36 - walkBob, 4, 4);
      ctx.fillStyle = hairHi;
      ctx.fillRect(0, -37 - walkBob, 2, 4);
    } else if (hairItem?.id === 'hair_anime') {
      ctx.fillStyle = hairMain;
      ctx.fillRect(-10, -33 - walkBob, 20, 6);
      ctx.fillRect(-11, -29 - walkBob, 4, 7);
      ctx.fillRect(-4, -35 - walkBob, 4, 3);
      ctx.fillRect(2, -36 - walkBob, 5, 4);
      ctx.fillRect(6, -29 - walkBob, 3, 4);
      ctx.fillStyle = hairHi;
      ctx.fillRect(-5, -31 - walkBob, 10, 2);
    } else if (hairItem?.id === 'hair_inferno') {
      const fWave = Math.sin(this.elapsedTime * 18) * 1.4;
      ctx.fillStyle = '#EA580C';
      ctx.fillRect(-10, -33 - walkBob, 20, 6);
      ctx.fillRect(-7, -37 - walkBob + fWave, 4, 5);
      ctx.fillRect(-1, -39 - walkBob - fWave, 5, 7);
      ctx.fillRect(5, -36 - walkBob + fWave * 0.6, 4, 4);
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(0, -36 - walkBob - fWave * 0.5, 3, 4);
    } else {
      ctx.fillStyle = hairMain;
      ctx.fillRect(-9, -32 - walkBob, 18, 5);
      ctx.fillRect(-10, -29 - walkBob, 3, 5);
      ctx.fillRect(4, -34 - walkBob, 4, 3);
    }

    // 7. Equipped Hat / Role Crown
    let headTopY = -36;
    if (hatItem) {
      if (hatItem.id === 'hat_straw') {
        ctx.fillStyle = '#0A1620';
        ctx.fillRect(-14, -33 - walkBob, 28, 3);
        ctx.fillStyle = '#EAB308';
        ctx.fillRect(-13, -32.5 - walkBob, 26, 2);
        ctx.fillRect(-8, -38 - walkBob, 16, 6);
        ctx.fillStyle = '#DC2626';
        ctx.fillRect(-8, -34 - walkBob, 16, 2);
        headTopY = -42;
      } else if (hatItem.id === 'hat_viking') {
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(-13, -39 - walkBob, 4, 6);
        ctx.fillRect(9, -39 - walkBob, 4, 6);
        ctx.fillStyle = '#64748B';
        ctx.fillRect(-10, -37 - walkBob, 20, 6);
        ctx.fillStyle = '#CBD5E1';
        ctx.fillRect(-10, -33 - walkBob, 20, 2);
        headTopY = -42;
      } else if (hatItem.id === 'hat_wizard') {
        ctx.fillStyle = '#312E81';
        ctx.fillRect(-13, -33 - walkBob, 26, 3);
        ctx.fillStyle = '#4F46E5';
        ctx.beginPath();
        ctx.moveTo(-9, -33 - walkBob);
        ctx.lineTo(0, -47 - walkBob);
        ctx.lineTo(9, -33 - walkBob);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(-8, -35 - walkBob, 16, 2);
        ctx.fillRect(-1, -41 - walkBob, 2.5, 2.5);
        headTopY = -49;
      } else if (hatItem.id === 'hat_horns') {
        ctx.fillStyle = '#7F1D1D';
        ctx.fillRect(-10, -39 - walkBob, 4, 8);
        ctx.fillRect(6, -39 - walkBob, 4, 8);
        ctx.fillStyle = '#EF4444';
        ctx.fillRect(-9, -40 - walkBob, 3, 7);
        ctx.fillRect(6, -40 - walkBob, 3, 7);
        headTopY = -43;
      } else if (hatItem.id === 'hat_crown') {
        ctx.fillStyle = '#0A1620';
        ctx.fillRect(-9, -40 - walkBob, 18, 8);
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(-8, -37 - walkBob, 16, 4);
        ctx.fillRect(-8, -40 - walkBob, 3.5, 3);
        ctx.fillRect(-2, -41.5 - walkBob, 4, 4.5);
        ctx.fillRect(4.5, -40 - walkBob, 3.5, 3);
        ctx.fillStyle = '#EF4444';
        ctx.fillRect(-1, -36 - walkBob, 2.4, 2.4);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(-6, -36 - walkBob, 1.8, 1.8);
        ctx.fillRect(4.5, -36 - walkBob, 1.8, 1.8);
        headTopY = -45;
      }
      // Note: hat_visor is drawn right over the eyes layer below!
    } else if (p.role === 'owner' || p.role === 'admin' || p.role === 'moderator' || p.role === 'vip') {
      ctx.fillStyle = '#0A1620';
      ctx.fillRect(-7, -38 - walkBob, 14, 6);
      ctx.fillStyle = roleMeta.color;
      ctx.fillRect(-6, -36 - walkBob, 12, 3);
      ctx.fillRect(-6, -38 - walkBob, 3, 2);
      ctx.fillRect(-1.5, -39 - walkBob, 3, 3);
      ctx.fillRect(3, -38 - walkBob, 3, 2);
      headTopY = -43;
    }

    // V2/V3.7 Floating Emerald Halo accessory
    if (activeBackId === 'wing_halo') {
      const hBob = Math.sin(this.elapsedTime * 4) * 1.4;
      const hy = headTopY - 3;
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
      // Huge expressive classic 5x5 Growtopia white eyes with dark top eyelash rim & reactive pupils
      const pupilShiftY = p.punchTimer > 0 ? Math.round(localPunchDy * 1.1) : isAirborne ? (p.vy < 0 ? -0.6 : 0.6) : 0;
      const pupilShiftX = p.punchTimer > 0 ? 0.6 : 0;
      // Dark crisp top eyelash rim
      ctx.fillStyle = '#0A1620';
      ctx.fillRect(-2.5, -26.8 - walkBob, 5, 1);
      ctx.fillRect(3.5, -26.8 - walkBob, 5, 1);
      // 5x5 white sclera
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-2.5, -25.8 - walkBob, 5, 4.8);
      ctx.fillRect(3.5, -25.8 - walkBob, 5, 4.8);
      // Expressive reactive dark pupils
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0 + pupilShiftX, -24.7 - walkBob + pupilShiftY, 2.2, 3.1);
      ctx.fillRect(6 + pupilShiftX, -24.7 - walkBob + pupilShiftY, 2.2, 3.1);
      // Bright pixel eye glint
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0 + pupilShiftX, -24.7 - walkBob + pupilShiftY, 1, 1.1);
      ctx.fillRect(6 + pupilShiftX, -24.7 - walkBob + pupilShiftY, 1, 1.1);
      if (p.punchTimer > 0) {
        // Determined furrowed Growtopia punching eyebrows + grit mouth
        ctx.fillStyle = '#2B1D14';
        ctx.fillRect(-2.5, -27.4 - walkBob, 3.2, 1.2);
        ctx.fillRect(0.2, -26.4 - walkBob, 2.2, 1.1);
        ctx.fillRect(3.5, -26.4 - walkBob, 2.2, 1.1);
        ctx.fillRect(5.2, -27.4 - walkBob, 3.2, 1.2);
        ctx.fillStyle = '#7C2D12';
        ctx.fillRect(0.5, -19.8 - walkBob, 5, 1.7);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(1.6, -19.5 - walkBob, 2.8, 0.9);
      } else {
        ctx.fillStyle = '#6B3A20';
        ctx.fillRect(0.5, -19.6 - walkBob, 4.6, 1.1);
        ctx.fillRect(5.1, -20.3 - walkBob, 1, 1);
      }
    }

    // Duct Tape (Mod /mute visual across mouth!)
    if (this.modFlags.muted) {
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(-1, -21 - walkBob, 9, 3);
      ctx.fillStyle = '#475569';
      ctx.fillRect(1, -20 - walkBob, 5, 1);
    }

    // Cyber Visor glowing lens drawn over eyes
    if (hatItem?.id === 'hat_visor') {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-3, -26 - walkBob, 12, 5);
      ctx.fillStyle = '#22D3EE';
      ctx.fillRect(-2, -25 - walkBob, 10, 3);
      ctx.fillStyle = '#ECFEFF';
      ctx.fillRect(-1, -24.5 - walkBob, 4, 1);
    }

    // Punching / Waving / Dancing / Dabbing Front Arm (recoils when alt back hand punches!)
    const punchReach = punchPhase * 14.5;
    let armY = -15 - walkBob + (isAirborne && punchPhase <= 0 ? -1.8 : 0);
    let armX = 4 + (punchPhase <= 0 ? legSwing * 0.45 : 0);
    if (punchPhase > 0) {
      if (useAltBackPunch) {
        // Front hand snaps back while alternate back fist delivers rapid jab
        armX = 4 - punchPhase * 3.8;
        armY = -14.5 - walkBob - localPunchDy * punchPhase * 2.2;
      } else {
        armX = 4 + localPunchDx * punchReach;
        armY = -15 - walkBob + localPunchDy * punchReach * 0.85;
      }
    } else if (p.punchTimer <= 0) {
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

    const handItem = getWearable(this.equippedGear.hand);
    if (handItem && handItem.subtype !== 'rod' && this.toolMode !== 'rod' && !this.activeFishing) {
      ctx.save();
      ctx.translate(armX + 4, armY + 2);
      const swingRot =
        punchPhase > 0 ? -0.3 + punchPhase * (useAltBackPunch ? 0.65 : 1.42) + localPunchDy * 0.65 : -0.55;
      ctx.rotate(swingRot);
      if (handItem.id === 'wpn_pickaxe') {
        ctx.fillStyle = '#92400E';
        ctx.fillRect(-1.5, -14, 3, 16);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(-6, -15, 13, 3.5);
        ctx.fillStyle = '#E0F2FE';
        ctx.fillRect(-4, -15, 9, 1.4);
      } else if (handItem.id === 'wpn_growsaber') {
        ctx.fillStyle = 'rgba(74, 222, 128, 0.35)';
        ctx.fillRect(-3.5, -22, 7, 19);
        ctx.fillStyle = '#22C55E';
        ctx.fillRect(-1.8, -21, 3.6, 18);
        ctx.fillStyle = '#D1FAE5';
        ctx.fillRect(-0.8, -20, 1.6, 16);
        ctx.fillStyle = '#334155';
        ctx.fillRect(-2, -3, 4, 5);
      } else if (handItem.id === 'wpn_flame_katana') {
        ctx.fillStyle = 'rgba(251, 146, 60, 0.36)';
        ctx.fillRect(-3, -23, 6, 20);
        ctx.fillStyle = '#F97316';
        ctx.fillRect(-1.4, -22, 2.8, 19);
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(-0.5, -21, 1.2, 17);
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(-3.5, -3.5, 7, 2);
        ctx.fillStyle = '#7F1D1D';
        ctx.fillRect(-1.5, -2, 3, 5);
      } else if (handItem.id === 'wpn_thunder_wand') {
        ctx.fillStyle = '#0EA5E9';
        ctx.fillRect(-1.4, -17, 2.8, 18);
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(0, -18, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(-1.5, -20.5, 3, 5);
      } else if (handItem.id === 'wpn_celestial_scythe') {
        ctx.fillStyle = '#312E81';
        ctx.fillRect(-1.5, -22, 3, 25);
        ctx.fillStyle = '#A855F7';
        ctx.beginPath();
        ctx.moveTo(0, -22);
        ctx.quadraticCurveTo(13, -24, 14, -12);
        ctx.quadraticCurveTo(8, -18, 0, -17);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#F472B6';
        ctx.fillRect(0, -22, 9, 2);
      }
      ctx.restore();
    }

    // Active striking fist coordinates for impact shockwave & smear trail
    const strikeX = useAltBackPunch ? backHandX : armX;
    const strikeY = useAltBackPunch ? backHandY : armY;

    // Snappy Growtopia 3-ray pixel impact burst + comic 4-point star + arc shockwave at active fist tip
    if (punchPhase > 0.35) {
      const aimAngle = Math.atan2(localPunchDy, localPunchDx);
      const tipX = strikeX + 3.5 + Math.cos(aimAngle) * 4.5;
      const tipY = strikeY + 3 + Math.sin(aimAngle) * 4.5;
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.rotate(aimAngle);
      ctx.globalAlpha = Math.min(0.95, (punchPhase - 0.32) * 1.5);
      ctx.strokeStyle = '#FFF9D6';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.arc(0, 0, 5.2 * punchPhase, -1.08, 1.08);
      ctx.stroke();
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 1.5;
      for (const rayAng of [-0.55, 0, 0.55]) {
        const r0 = 2.6 * punchPhase;
        const r1 = (7.4 + (rayAng === 0 ? 2.2 : 0)) * punchPhase;
        ctx.beginPath();
        ctx.moveTo(Math.cos(rayAng) * r0, Math.sin(rayAng) * r0);
        ctx.lineTo(Math.cos(rayAng) * r1, Math.sin(rayAng) * r1);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Subtle motion smear trail behind fast-thrusting active Growtopia fist
    if (punchPhase > 0.45) {
      ctx.save();
      ctx.globalAlpha = 0.28 * punchPhase;
      ctx.fillStyle = '#F8CFA6';
      ctx.fillRect(strikeX - localPunchDx * 4.6, strikeY - localPunchDy * 3.8 + 1, 5, 4);
      ctx.restore();
    }

    // Chunky detached classic Growtopia front fist with specular highlight & pixel knuckle creases
    const fistScale = punchPhase > 0.5 && !useAltBackPunch ? 1 : 0;
    ctx.fillStyle = '#0A1620';
    ctx.fillRect(armX, armY - fistScale * 0.5, 7 + fistScale, 6 + fistScale);
    ctx.fillStyle = isHurt ? '#FEE2E2' : '#F8CFA6';
    ctx.fillRect(armX + 1, armY + 1 - fistScale * 0.5, 5 + fistScale, 4 + fistScale);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.fillRect(armX + 1, armY + 1 - fistScale * 0.5, 4 + fistScale, 1);
    ctx.fillStyle = 'rgba(130, 72, 38, 0.48)';
    ctx.fillRect(armX + 4 + fistScale, armY + 2 - fistScale * 0.5, 1, 2);
    ctx.fillRect(armX + 1, armY + 4, 4 + fistScale, 1);

    ctx.restore();

    // Compact diegetic HP bar right above player whenever injured
    if (this.hp < this.maxHp && this.hp > 0 && !this.modFlags.invis) {
      const barW = 26;
      const bx = Math.round(cx - barW * 0.5);
      const by = Math.round(footY - (p.role === 'player' ? 42 : 48));
      const ratio = Math.max(0, Math.min(1, this.hp / this.maxHp));
      ctx.fillStyle = '#08141C';
      ctx.fillRect(bx - 1, by - 1, barW + 2, 5);
      ctx.fillStyle = '#450A0A';
      ctx.fillRect(bx, by, barW, 3);
      ctx.fillStyle = ratio > 0.5 ? '#22C55E' : ratio > 0.25 ? '#F59E0B' : '#EF4444';
      ctx.fillRect(bx, by, Math.max(1, Math.round(barW * ratio)), 3);
    }

    // Moderator /freeze translucent ice block overlay
    if (this.modFlags.frozen) {
      ctx.fillStyle = 'rgba(125, 211, 252, 0.42)';
      ctx.fillRect(p.x - 4, p.y - 6, p.w + 8, p.h + 8);
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 2;
      ctx.strokeRect(p.x - 4, p.y - 6, p.w + 8, p.h + 8);
    }

    // Floating Nameplate + Supporter/Role Tag + Growtopia Speech / Emote Bubble
    if (this.phase !== 'title') {
      const isSuperSup = this.supporterTier === 'super_supporter';
      const isSup = this.supporterTier === 'supporter';
      const rolePrefix = p.role === 'player' ? '' : `[${roleMeta.shortLabel}] `;
      const supPrefix = isSuperSup ? '[SS] ' : isSup ? '[SUP] ' : '';
      const label = `${supPrefix}${rolePrefix}${p.displayName}`;
      const labelY = isSuperSup
        ? p.y - (p.role === 'player' ? 14 : 21)
        : p.y - (p.role === 'player' ? 10 : 17);

      ctx.save();
      ctx.textAlign = 'center';
      if (isSuperSup) {
        // Super Supporter exclusive: BIG glowing golden nickname!
        ctx.font = '900 14.5px "Outfit", sans-serif';
        ctx.lineWidth = 4.2;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(6, 16, 24, 0.96)';
        ctx.shadowColor = 'rgba(253, 224, 71, 0.82)';
        ctx.shadowBlur = 11;
        ctx.strokeText(label, cx, labelY);
        const grad = ctx.createLinearGradient(cx, labelY - 14, cx, labelY + 2);
        grad.addColorStop(0, '#FFFBEB');
        grad.addColorStop(0.55, '#FDE047');
        grad.addColorStop(1, '#F59E0B');
        ctx.fillStyle = grad;
        ctx.fillText(label, cx, labelY);
      } else if (isSup) {
        ctx.font = '800 10.5px "Plus Jakarta Sans", sans-serif';
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = 'rgba(6, 16, 24, 0.92)';
        ctx.strokeText(label, cx, labelY);
        ctx.fillStyle = p.role === 'player' ? '#7DD3FC' : roleMeta.nameColor;
        ctx.fillText(label, cx, labelY);
      } else {
        ctx.font = '700 9.5px "Plus Jakarta Sans", sans-serif';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(6, 16, 24, 0.9)';
        ctx.strokeText(label, cx, labelY);
        ctx.fillStyle = roleMeta.nameColor;
        ctx.fillText(label, cx, labelY);
      }
      ctx.restore();

      const emDef = emote ? getEmoteById(emote) : undefined;
      const bubbleText = this.speechBubbleText || (emDef ? `${emDef.symbol} ${emDef.label}` : '');
      if (bubbleText) {
        const isChatBubble = Boolean(this.speechBubbleText);
        ctx.font = '700 8.5px "Outfit", sans-serif';
        ctx.textAlign = 'center';
        const maxW = 156;
        const measured = Math.min(maxW, ctx.measureText(bubbleText).width);
        const bw = Math.max(30, Math.round(measured + 14));
        const bh = 16;
        const bx = Math.round(cx - bw * 0.5);
        const bubbleOffset = isSuperSup ? 33 : 27;
        const by = Math.round(labelY - bubbleOffset - Math.sin(this.elapsedTime * 4) * 1.1);
        // Authentic classic Growtopia cream-white rounded chat bubble (dark teal for emotes)
        ctx.fillStyle = isChatBubble ? 'rgba(255, 253, 245, 0.96)' : 'rgba(11, 42, 60, 0.94)';
        ctx.fillRect(bx + 1, by, bw - 2, bh);
        ctx.fillRect(bx, by + 1, bw, bh - 2);
        ctx.strokeStyle = isChatBubble ? '#071B27' : emDef?.color ?? '#FFE66D';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(bx, by, bw, bh);
        // Pointed bottom speech tail
        const txTail = Math.round(cx);
        ctx.fillStyle = isChatBubble ? '#071B27' : emDef?.color ?? '#FFE66D';
        ctx.fillRect(txTail - 3, by + bh, 6, 2);
        ctx.fillRect(txTail - 1.5, by + bh + 2, 3, 2);
        ctx.fillStyle = isChatBubble ? 'rgba(255, 253, 245, 0.96)' : 'rgba(11, 42, 60, 0.94)';
        ctx.fillRect(txTail - 2, by + bh - 1, 4, 2);
        ctx.fillRect(txTail - 1, by + bh + 1, 2, 1.5);
        ctx.fillStyle = isChatBubble ? '#0B1D29' : emDef?.color ?? '#FFE66D';
        ctx.fillText(bubbleText, cx, by + 11, maxW);
      }
    }
  }

  private isNpcGroundTile(tx: number, ty: number): boolean {
    if (tx < 0 || tx >= this.world.width) return true;
    if (ty < 0) return false;
    if (ty >= this.world.height) return true;
    const fgId = this.world.fg[ty * this.world.width + tx];
    if (fgId === AIR_ID) return false;
    const col = getBlock(fgId)?.collision ?? 'none';
    return col === 'solid' || col === 'platform' || col === 'bounce';
  }

  public spawnCustomNpc(kind: NpcKind, name?: string, nearTx?: number): NpcActor {
    const tx = nearTx ?? Math.floor((this.player.x + this.player.w * 0.5) / TILE_SIZE);
    const npc = createCustomNpc(this.world, kind, name, tx);
    this.npcs.push(npc);
    this.spawnBurst(npc.x + npc.w * 0.5, npc.y + npc.h * 0.5, npc.color, 10, 110);
    return npc;
  }

  public clearCustomNpcs(): number {
    const before = this.npcs.length;
    this.npcs = this.npcs.filter((n) => !n.isCustomBot);
    return before - this.npcs.length;
  }

  public getNpcCount(): number {
    return this.npcs.length;
  }

  public setServerModifiers(gemMult: number, speedMult: number): void {
    this.serverGemMultiplier = Math.max(0.5, Math.min(10, gemMult));
    this.serverSpeedMultiplier = Math.max(0.75, Math.min(2.2, speedMult));
  }

  public getPlayerNetState() {
    return {
      x: this.player.x,
      y: this.player.y,
      vx: this.player.vx,
      vy: this.player.vy,
      facing: this.player.facing,
      punching: this.player.punchTimer > 0.04,
      avatarColor: this.player.avatarColor,
    };
  }

  public upsertRemotePlayer(p: {
    id: string;
    name?: string;
    role?: PlayerActor['role'];
    avatarColor?: string;
    accessory?: string;
    x: number;
    y: number;
    vx?: number;
    vy?: number;
    facing?: 1 | -1;
    punching?: boolean;
  }): void {
    const existing = this.remotePlayers.get(p.id);
    if (existing) {
      existing.targetX = p.x;
      existing.targetY = p.y;
      existing.vx = p.vx ?? 0;
      existing.vy = p.vy ?? 0;
      existing.facing = p.facing ?? existing.facing;
      existing.punching = Boolean(p.punching);
      if (p.name) existing.name = p.name;
      if (p.role) existing.role = p.role;
      if (p.avatarColor) existing.avatarColor = p.avatarColor;
      if (p.accessory) existing.accessory = p.accessory;
      existing.lastSeenAt = this.elapsedTime;
    } else {
      this.remotePlayers.set(p.id, {
        id: p.id,
        name: p.name || 'Player',
        role: p.role || 'player',
        avatarColor: p.avatarColor || '#38BDF8',
        accessory: p.accessory || 'none',
        x: p.x,
        y: p.y,
        targetX: p.x,
        targetY: p.y,
        vx: p.vx ?? 0,
        vy: p.vy ?? 0,
        facing: p.facing ?? 1,
        punching: Boolean(p.punching),
        walkPhase: 0,
        speechText: '',
        speechTimer: 0,
        lastSeenAt: this.elapsedTime,
      });
    }
  }

  public removeRemotePlayer(id: string): void {
    this.remotePlayers.delete(id);
  }

  public clearRemotePlayers(): void {
    this.remotePlayers.clear();
  }

  public showRemotePlayerChat(id: string, text: string): void {
    const p = this.remotePlayers.get(id);
    if (!p) return;
    p.speechText = text.slice(0, 72);
    p.speechTimer = 4.5;
  }

  public applyRemoteTileDelta(tx: number, ty: number, fg?: number, bg?: number): void {
    if (tx < 0 || tx >= this.world.width || ty < 0 || ty >= this.world.height) return;
    const idx = ty * this.world.width + tx;
    if (fg !== undefined) this.world.fg[idx] = fg;
    if (bg !== undefined) this.world.bg[idx] = bg;
    this.paintTileWithNeighbors(tx, ty);
  }

  private updateRemotePlayers(dt: number): void {
    const blend = 1 - Math.exp(-14 * dt);
    for (const [id, p] of this.remotePlayers.entries()) {
      p.x += (p.targetX - p.x) * blend;
      p.y += (p.targetY - p.y) * blend;
      if (Math.abs(p.vx) > 10 || Math.hypot(p.targetX - p.x, p.targetY - p.y) > 2) {
        p.walkPhase += dt * 11;
      } else {
        p.walkPhase = 0;
      }
      if (p.speechTimer > 0) {
        p.speechTimer = Math.max(0, p.speechTimer - dt);
        if (p.speechTimer === 0) p.speechText = '';
      }
      if (this.elapsedTime - p.lastSeenAt > 45) {
        this.remotePlayers.delete(id);
      }
    }
  }

  private drawNpcs(ctx: CanvasRenderingContext2D): void {
    for (const npc of this.npcs) {
      const cx = npc.x + npc.w * 0.5;
      const footY = npc.y + npc.h;
      const isFacingRight = npc.facing === 1;
      const stride = Math.sin(npc.walkPhase) * 2.5;
      const bob = Math.abs(Math.sin(npc.walkPhase)) * 1.4;
      const isBlinking = npc.blinkTimer < 0;

      // Ground drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(cx, footY + 1, 10.5, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(cx, footY - bob);
      if (!isFacingRight) {
        ctx.scale(-1, 1);
      }

      // Legs / Shoes with walking stride
      ctx.fillStyle = '#071A24';
      ctx.fillRect(-7 + stride, -6, 6, 6);
      ctx.fillRect(1 - stride, -6, 6, 6);
      ctx.fillStyle = npc.hairColor;
      ctx.fillRect(-6 + stride, -5, 4, 4);
      ctx.fillRect(2 - stride, -5, 4, 4);

      // Pants
      ctx.fillStyle = '#0A1926';
      ctx.fillRect(-7, -13, 14, 8);
      ctx.fillStyle = '#1E3A8A';
      ctx.fillRect(-6, -12, 12, 6);

      // Shirt / Tunic with glossy top rim
      ctx.fillStyle = '#071A24';
      ctx.fillRect(-9, -22, 18, 11);
      ctx.fillStyle = npc.color;
      ctx.fillRect(-8, -21, 16, 9);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.fillRect(-8, -21, 16, 2);

      // Floating tiny Growtopia hands
      const handBob = Math.sin(this.elapsedTime * 3.5 + npc.x * 0.05) * 1.1;
      ctx.fillStyle = '#071A24';
      ctx.fillRect(7, -17 + handBob, 6, 5);
      ctx.fillStyle = '#F8CFA6';
      ctx.fillRect(8, -16 + handBob, 4, 3);

      // Head / Skin
      ctx.fillStyle = '#071A24';
      ctx.fillRect(-8, -33, 16, 12);
      ctx.fillStyle = '#F8CFA6';
      ctx.fillRect(-7, -32, 14, 10);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fillRect(-7, -32, 14, 2);

      // Eyes (blinking)
      ctx.fillStyle = '#071B27';
      if (isBlinking) {
        ctx.fillRect(-2, -28, 3, 1);
        ctx.fillRect(3, -28, 3, 1);
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-2, -29, 3, 4);
        ctx.fillRect(3, -29, 3, 4);
        ctx.fillStyle = '#071B27';
        ctx.fillRect(-1, -28, 2, 3);
        ctx.fillRect(4, -28, 2, 3);
      }

      // Friendly smile
      ctx.fillStyle = '#7C2D12';
      ctx.fillRect(0, -24, 4, 1);

      // Distinct hair / hat styling
      if (npc.hatStyle === 'crown') {
        ctx.fillStyle = '#071A24';
        ctx.fillRect(-8, -37, 16, 5);
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(-7, -36, 14, 4);
        ctx.fillRect(-7, -39, 3, 3);
        ctx.fillRect(-1.5, -40, 3, 4);
        ctx.fillRect(4, -39, 3, 3);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(-1, -35, 2, 2);
      } else if (npc.hatStyle === 'cap') {
        ctx.fillStyle = '#071A24';
        ctx.fillRect(-9, -36, 18, 5);
        ctx.fillStyle = npc.color;
        ctx.fillRect(-8, -35, 16, 3);
        ctx.fillRect(4, -33, 6, 2);
      } else if (npc.hatStyle === 'wizard') {
        ctx.fillStyle = '#071A24';
        ctx.fillRect(-9, -35, 18, 4);
        ctx.fillStyle = '#6D28D9';
        ctx.fillRect(-8, -34, 16, 2);
        ctx.beginPath();
        ctx.moveTo(-6, -34);
        ctx.lineTo(0, -44);
        ctx.lineTo(6, -34);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(-1, -39, 2, 2);
      } else if (npc.hatStyle === 'helmet') {
        ctx.fillStyle = '#071A24';
        ctx.fillRect(-9, -36, 18, 6);
        ctx.fillStyle = '#475569';
        ctx.fillRect(-8, -35, 16, 4);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(2, -33, 5, 2);
      } else if (npc.hatStyle === 'antenna') {
        ctx.fillStyle = npc.hairColor;
        ctx.fillRect(-8, -35, 16, 3);
        ctx.fillStyle = '#94A3B8';
        ctx.fillRect(-1, -41, 2, 6);
        ctx.fillStyle = Math.sin(this.elapsedTime * 6 + npc.x) > 0 ? '#34D399' : '#38BDF8';
        ctx.fillRect(-2, -43, 4, 3);
      } else {
        ctx.fillStyle = npc.hairColor;
        ctx.fillRect(-8, -35, 16, 3);
      }

      ctx.restore();

      // Nameplate with role prefix
      const roleMeta = ROLE_META[npc.role];
      const prefix = npc.type === 'bot' ? '[BOT] ' : npc.type === 'merchant' ? '[NPC] ' : '[GUIDE] ';
      const nameY = npc.y - 14 - bob;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '800 8.5px "Plus Jakarta Sans", sans-serif';
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = 'rgba(6, 16, 24, 0.92)';
      const label = `${prefix}${npc.name}`;
      ctx.strokeText(label, cx, nameY);
      ctx.fillStyle = roleMeta.nameColor;
      ctx.fillText(label, cx, nameY);
      ctx.restore();

      // Classic Growtopia cream speech bubble
      if (npc.currentSpeech && this.phase !== 'title') {
        const speech = npc.currentSpeech;
        ctx.font = '700 7.8px "Outfit", sans-serif';
        ctx.textAlign = 'center';
        const maxW = 148;
        const measured = Math.min(maxW, ctx.measureText(speech).width);
        const bw = Math.max(30, Math.round(measured + 12));
        const bh = 14;
        const bx = Math.round(cx - bw * 0.5);
        const by = Math.round(nameY - 22 - Math.sin(this.elapsedTime * 3 + npc.x * 0.04) * 1.1);

        ctx.fillStyle = 'rgba(255, 253, 245, 0.96)';
        ctx.fillRect(bx + 1, by, bw - 2, bh);
        ctx.fillRect(bx, by + 1, bw, bh - 2);
        ctx.strokeStyle = '#071B27';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(bx, by, bw, bh);

        ctx.fillStyle = '#071B27';
        ctx.fillRect(Math.round(cx) - 2, by + bh, 4, 2);
        ctx.fillStyle = 'rgba(255, 253, 245, 0.96)';
        ctx.fillRect(Math.round(cx) - 1, by + bh - 1, 2, 1.5);

        ctx.fillStyle = '#0B1D29';
        ctx.fillText(speech, cx, by + 10, maxW);
      }
    }
  }

  private drawRemotePlayers(ctx: CanvasRenderingContext2D): void {
    for (const rp of this.remotePlayers.values()) {
      const cx = rp.x + 11;
      const footY = rp.y + 28;
      const stride = Math.sin(rp.walkPhase) * 2.8;
      const bob = Math.abs(Math.sin(rp.walkPhase)) * 1.4;
      const roleMeta = ROLE_META[rp.role] ?? ROLE_META.player;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(cx, footY + 1, 10.5, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(cx, footY - bob);
      if (rp.facing === -1) ctx.scale(-1, 1);

      // Feet & pants
      ctx.fillStyle = '#071A24';
      ctx.fillRect(-7 + stride, -6, 6, 6);
      ctx.fillRect(1 - stride, -6, 6, 6);
      ctx.fillStyle = '#1E3A8A';
      ctx.fillRect(-6, -12, 12, 6);

      // Torso
      ctx.fillStyle = '#071A24';
      ctx.fillRect(-9, -22, 18, 11);
      ctx.fillStyle = rp.avatarColor;
      ctx.fillRect(-8, -21, 16, 9);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.fillRect(-8, -21, 16, 2);

      // Punching / idle fist
      const punchReach = rp.punching ? 9 : 0;
      ctx.fillStyle = '#071A24';
      ctx.fillRect(7 + punchReach, -17, 6, 5);
      ctx.fillStyle = '#F8CFA6';
      ctx.fillRect(8 + punchReach, -16, 4, 3);

      // Head
      ctx.fillStyle = '#071A24';
      ctx.fillRect(-8, -33, 16, 12);
      ctx.fillStyle = '#F8CFA6';
      ctx.fillRect(-7, -32, 14, 10);
      ctx.fillStyle = '#071B27';
      ctx.fillRect(-1, -28, 2, 3);
      ctx.fillRect(4, -28, 2, 3);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(-8, -35, 16, 3);

      ctx.restore();

      // Nameplate
      const nameY = rp.y - 11 - bob;
      const prefix = rp.role === 'player' ? '' : `[${roleMeta.shortLabel}] `;
      const label = `${prefix}${rp.name}`;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '800 9px "Plus Jakarta Sans", sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(6, 16, 24, 0.92)';
      ctx.strokeText(label, cx, nameY);
      ctx.fillStyle = roleMeta.nameColor;
      ctx.fillText(label, cx, nameY);
      ctx.restore();

      if (rp.speechText) {
        ctx.font = '700 8px "Outfit", sans-serif';
        ctx.textAlign = 'center';
        const maxW = 148;
        const bw = Math.max(28, Math.round(Math.min(maxW, ctx.measureText(rp.speechText).width) + 12));
        const bh = 15;
        const bx = Math.round(cx - bw * 0.5);
        const by = Math.round(nameY - 23);
        ctx.fillStyle = 'rgba(255, 253, 245, 0.96)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = '#071B27';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.fillStyle = '#0B1D29';
        ctx.fillText(rp.speechText, cx, by + 10.5, maxW);
      }
    }
  }
}
