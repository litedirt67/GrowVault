import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  getBlock,
  isGaiaBeaconBlock,
  isGearSeedId,
  isMagplantBlock,
  isSeedId,
  isUnstableTesseractBlock,
} from './assets/blocks/index';
import { soundEngine } from './assets/audio/soundEngine';
import { auth, googleProvider } from './firebase/config';
import {
  appendCloudAuditLog,
  ensureCloudPlayerProfile,
  listPublicCloudWorlds,
  loadCloudVaultStorage,
  loadCloudWorld,
  saveCloudPlayerProgress,
  saveCloudWorld,
  subscribeToCloudWorld,
  upsertCloudVaultSlot,
} from './firebase/syncService';
import { parseWorldBackup, serializeWorldBackup } from './game/backup';
import { parseAndExecuteCommand } from './game/commands';
import { getCollectorLabel, type CollectorMachineData } from './game/collectors';
import { isDisplayBoxBlock, type DisplayBoxData } from './game/displayBox';
import { parseDoorDestination, type DoorConfig } from './game/doors';
import { GrowVaultEngine } from './game/engine';
import {
  addToBackpack,
  craftSpliceRecipe,
  createStarterBackpack,
  createStarterVaultStorage,
  depositToVault,
  getItemCount,
  MAX_BACKPACK_SLOTS,
  MAX_STACK_BACKPACK,
  removeFromBackpack,
  sortBackpack,
  withdrawFromVault,
  type InventorySortMode,
} from './game/inventory';
import type { PlacedLock } from './game/locks';
import { canEditWorld, getRoleRank, hasMinRole, ROLE_META } from './game/roles';
import {
  buyGearSeed,
  buyShopOffer,
  computeTrashGemRefund,
  convertLockCurrency,
  getSupporterUpgradeCost,
  type AvatarAccessory,
  type LockConversionKind,
} from './game/shop';
import {
  buyWearable as buyWearableItem,
  getAllWearableIds,
  getEquipDramaticEffect,
  getStarterEquippedGear,
  getStarterOwnedWearables,
  getWearable,
  sanitizeStoredWearables,
  type EquippedGear,
  type VfxQuality,
} from './game/wearables';
import { generateWorld, sanitizeWorldName } from './game/worldGen';
import type {
  ChatMessage,
  FishCatchEvent,
  GamePhase,
  HudSnapshot,
  InventorySlot,
  Role,
  StorageSlot,
  SupporterTier,
  ToolMode,
  WorldData,
  WorldSummary,
  WorldTheme,
} from './game/types';
import { AssetExplorerModal } from './components/AssetExplorerModal';
import {
  AuthSecurityModal,
  type AuthServerStatus,
  type VaultAccountSummary,
} from './components/AuthSecurityModal';
import { CollectorModal } from './components/CollectorModal';
import { DisplayBoxModal } from './components/DisplayBoxModal';
import { DoorEditModal } from './components/DoorEditModal';
import { HudOverlay } from './components/HudOverlay';
import { InventoryModal, type InventoryTabKey } from './components/InventoryModal';
import { LockEditModal } from './components/LockEditModal';
import { PauseModal, type TouchControlMode } from './components/PauseModal';
import { SignEditModal } from './components/SignEditModal';
import { TitleOverlay, type TitleStage } from './components/TitleOverlay';
import { WorldBrowserModal } from './components/WorldBrowserModal';
import type { NpcActor, NpcKind } from './game/npc';
import { GrowVaultRealtimeClient, type PrivateServerInfo } from './game/realtimeClient';
import { NativeAppModal, type HubTab } from './components/NativeAppModal';
import { NpcModal } from './components/NpcModal';
import { OfflineIndicator } from './components/OfflineIndicator';

type ActiveModal = null | 'inventory' | 'assets' | 'worlds' | 'security' | 'native_app';

const WEATHER_CYCLE: readonly WorldTheme[] = ['daylight', 'sunset', 'night', 'harvest', 'crystal'];

function shouldAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

function getInitialWorldParam(): string {
  if (typeof window === 'undefined') return 'START';
  const params = new URLSearchParams(window.location.search);
  return sanitizeWorldName(params.get('world') || '') || 'START';
}

function getInitialServerParam(): string {
  if (typeof window === 'undefined') return 'OFFICIAL';
  const params = new URLSearchParams(window.location.search);
  const raw = (params.get('server') || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
  return raw || 'OFFICIAL';
}

function getNpcRewardStorageKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `gv_npc_rewards_${y}-${m}-${d}`;
}

export default function App() {
  const initialAutostart = useMemo(() => shouldAutostart(), []);
  const initialWorldName = useMemo(() => getInitialWorldParam(), []);
  const initialServerCode = useMemo(() => getInitialServerParam(), []);

  const [phase, setPhase] = useState<GamePhase>(initialAutostart ? 'playing' : 'title');
  const [titleStage, setTitleStage] = useState<TitleStage>('splash');
  const [recentWorlds, setRecentWorlds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('gv_recent_worlds_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((v): v is string => typeof v === 'string').slice(0, 8);
        }
      }
    } catch {
      // ignore storage errors
    }
    return ['START', 'BUYWL', 'FARM'];
  });
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [nativeAppInitialTab, setNativeAppInitialTab] = useState<HubTab>('servers');
  const [inventoryInitialTab, setInventoryInitialTab] = useState<InventoryTabKey>('backpack');
  const [activeNpc, setActiveNpc] = useState<NpcActor | null>(null);
  const [claimedNpcIds, setClaimedNpcIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(getNpcRewardStorageKey());
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
    } catch {
      return [];
    }
  });
  const [serverCode, setServerCode] = useState<string>(initialServerCode);
  const [serverPasscode, setServerPasscode] = useState<string | undefined>(undefined);
  const [activeServer, setActiveServer] = useState<PrivateServerInfo | null>(null);
  const [wsStatus, setWsStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  const [wsLatencyMs, setWsLatencyMs] = useState<number | undefined>(undefined);
  const [remotePeersCount, setRemotePeersCount] = useState<number>(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatPrefill, setChatPrefill] = useState('');
  const [muted, setMuted] = useState(false);
  const [showMinimap, setShowMinimap] = useState(false);
  const [inventoryDrawerOpen, setInventoryDrawerOpen] = useState(false);
  const [editingSign, setEditingSign] = useState<{
    tx: number;
    ty: number;
    text: string;
    canEdit: boolean;
  } | null>(null);
  const [editingLock, setEditingLock] = useState<{
    lock: PlacedLock;
    canEdit: boolean;
  } | null>(null);
  const [editingDoor, setEditingDoor] = useState<{
    door: DoorConfig;
    blockId: number;
    canEdit: boolean;
  } | null>(null);
  const [editingDisplayBox, setEditingDisplayBox] = useState<{
    box: DisplayBoxData;
    canEdit: boolean;
  } | null>(null);
  const [editingCollector, setEditingCollector] = useState<{
    machine: CollectorMachineData;
    allMachines: CollectorMachineData[];
    canEdit: boolean;
  } | null>(null);
  const [fishCatchBanner, setFishCatchBanner] = useState<FishCatchEvent | null>(null);
  const fishCatchTimerRef = useRef<number | null>(null);

  // Player inventory, vault storage, currency & avatar cosmetics
  const [backpack, setBackpack] = useState<InventorySlot[]>(() => createStarterBackpack());
  const [vault, setVault] = useState<StorageSlot[]>(() => createStarterVaultStorage());
  const [gems, setGems] = useState<number>(350);
  const [xp, setXp] = useState<number>(0);
  const [level, setLevel] = useState<number>(1);
  const [avatarColor, setAvatarColor] = useState<string>('#2563EB');
  const [avatarAccessory, setAvatarAccessory] = useState<AvatarAccessory>('none');

  // V3.7 Equipable Wearables (7 slots, persisted safely in localStorage)
  const initialWearables = useMemo(() => {
    try {
      const raw = window.localStorage.getItem('gv_wearables_v1');
      if (raw) return sanitizeStoredWearables(JSON.parse(raw));
    } catch {
      // ignore storage failures
    }
    return {
      owned: getStarterOwnedWearables(),
      equipped: getStarterEquippedGear(),
    };
  }, []);
  const [ownedWearables, setOwnedWearables] = useState<string[]>(initialWearables.owned);
  const [equippedGear, setEquippedGear] = useState<EquippedGear>(initialWearables.equipped);
  const [supporterTier, setSupporterTier] = useState<SupporterTier>(() => {
    if (typeof window === 'undefined') return 'none';
    try {
      const raw = window.localStorage.getItem('gv_supporter_tier_v1');
      if (raw === 'supporter' || raw === 'super_supporter') return raw;
    } catch {
      // ignore storage failures
    }
    return 'none';
  });
  const supporterTierRef = useRef<SupporterTier>(supporterTier);
  supporterTierRef.current = supporterTier;

  // V3.7 Action Menu Settings (touch controls, dramatic VFX intensity, camera zoom)
  const [touchMode, setTouchMode] = useState<TouchControlMode>('auto');
  const [vfxQuality, setVfxQuality] = useState<VfxQuality>('normal');
  const [cameraZoom, setCameraZoom] = useState<number>(1.45);
  const [securityModalPreset, setSecurityModalPreset] = useState<{
    tab: 'auth' | 'security' | 'roles' | 'termux';
    authMode: 'login' | 'register';
  }>({ tab: 'auth', authMode: 'login' });

  // Tool & Hotbar selection
  const [toolMode, setToolMode] = useState<ToolMode>('fist');
  const [selectedBlockId, setSelectedBlockId] = useState<number | null>(null);

  // Firebase Auth state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudRole, setCloudRole] = useState<Role>('player');
  const [cloudDisplayName, setCloudDisplayName] = useState<string | null>(null);
  const [cloudWorlds, setCloudWorlds] = useState<WorldSummary[]>([]);
  const [loadingCloudWorlds, setLoadingCloudWorlds] = useState(false);

  // Encrypted Server Vault state (strictly in React memory — never localStorage!)
  const [authStatus, setAuthStatus] = useState<AuthServerStatus | null>(null);
  const [vaultToken, setVaultToken] = useState<string | null>(null);
  const [vaultAccount, setVaultAccount] = useState<VaultAccountSummary | null>(null);

  const [customNick, setCustomNick] = useState<string | null>(null);
  const [broadcastBanner, setBroadcastBanner] = useState<{
    scope: 'sb' | 'mod' | 'server' | 'legendary' | 'mythic';
    sender: string;
    text: string;
    fishId?: string;
  } | null>(null);
  const broadcastTimerRef = useRef<number | null>(null);
  const showBroadcastBannerRef = useRef<
    (
      scope: 'sb' | 'mod' | 'server' | 'legendary' | 'mythic',
      sender: string,
      text: string,
      fishId?: string,
      durationMs?: number
    ) => void
  >(() => {});
  const toggleEquipWearableRef = useRef<(id: string) => void>(() => {});
  const equippedGearRef = useRef<EquippedGear>({});
  const ownedWearablesRef = useRef<string[]>([]);

  // Effective identity merges Firebase + Server Vault safely using highest verified role
  const actorId = firebaseUser?.uid ?? vaultAccount?.id ?? 'guest_local';
  const playerName =
    customNick ?? vaultAccount?.displayName ?? cloudDisplayName ?? 'GuestBuilder';
  const effectiveRole: Role = useMemo(() => {
    const vRole = vaultAccount?.role ?? 'player';
    const cRole = firebaseUser ? cloudRole : 'player';
    return getRoleRank(vRole) >= getRoleRank(cRole) ? vRole : cRole;
  }, [vaultAccount?.role, firebaseUser, cloudRole]);

  // HUD snapshot (discrete throttled updates from engine)
  const [hud, setHud] = useState<HudSnapshot>({
    worldName: initialWorldName,
    worldTheme: 'daylight',
    ownerName: 'GrowVault',
    isLocked: false,
    tileX: 32,
    tileY: 17,
    rleRuns: 0,
    rleBytes: 0,
    rawBytes: 64 * 36 * 4,
    blocksBroken: 0,
    blocksPlaced: 0,
    hp: 100,
    maxHp: 100,
    isDead: false,
    respawnTimer: 0,
    fishingState: 'idle',
  });

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome-1',
      sender: 'System',
      text: 'GrowVault V5.1 · 7.209 item · BGL #7188 · Magplant #5638 · /help',
      kind: 'system',
      timestamp: Date.now(),
    },
  ]);

  // Refs for isolated 60Hz engine mount & debounced Firestore saves
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GrowVaultEngine | null>(null);
  const localWorldCacheRef = useRef<Map<string, WorldData>>(new Map());
  const worldSaveTimerRef = useRef<number | null>(null);
  const playerSaveTimerRef = useRef<number | null>(null);
  const backpackRef = useRef(backpack);
  const gemsRef = useRef(gems);
  const xpRef = useRef(xp);
  const levelRef = useRef(level);
  const avatarColorRef = useRef(avatarColor);
  const playerNameRef = useRef(playerName);
  const actorIdRef = useRef(actorId);
  const effectiveRoleRef = useRef(effectiveRole);
  const firebaseUserRef = useRef(firebaseUser);
  const vaultTokenRef = useRef(vaultToken);
  const currentWorldNameRef = useRef(initialWorldName);
  const realtimeRef = useRef<GrowVaultRealtimeClient | null>(null);
  const activeServerRef = useRef<PrivateServerInfo | null>(null);
  const avatarAccessoryRef = useRef<AvatarAccessory>(avatarAccessory);
  const lastMoveSentRef = useRef<string>('');
  const joinedServerMotdRef = useRef<string>('');

  backpackRef.current = backpack;
  gemsRef.current = gems;
  xpRef.current = xp;
  levelRef.current = level;
  avatarColorRef.current = avatarColor;
  avatarAccessoryRef.current = avatarAccessory;
  playerNameRef.current = playerName;
  actorIdRef.current = actorId;
  effectiveRoleRef.current = effectiveRole;
  firebaseUserRef.current = firebaseUser;
  vaultTokenRef.current = vaultToken;
  activeServerRef.current = activeServer;

  const pushChat = useCallback(
    (
      text: string,
      kind: ChatMessage['kind'] = 'system',
      sender: string = 'System',
      role?: Role,
      badge?: string,
      msgSupporterTier?: SupporterTier
    ) => {
      setChatMessages((prev) => {
        const next: ChatMessage[] = [
          ...prev,
          {
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            sender,
            role,
            supporterTier: msgSupporterTier,
            text,
            kind,
            badge,
            timestamp: Date.now(),
          },
        ];
        return next.length > 60 ? next.slice(-60) : next;
      });
    },
    []
  );

  // Sync document.body.dataset.state immediately on phase change
  useEffect(() => {
    document.body.dataset.state = phase;
    engineRef.current?.setPhase(phase);
  }, [phase]);

  // Block canvas movement when modals, editors, or chat input are open
  useEffect(() => {
    engineRef.current?.setInputBlocked(
      activeModal !== null ||
        editingSign !== null ||
        editingLock !== null ||
        editingDoor !== null ||
        editingDisplayBox !== null ||
        editingCollector !== null ||
        chatOpen
    );
  }, [
    activeModal,
    editingSign,
    editingLock,
    editingDoor,
    editingDisplayBox,
    editingCollector,
    chatOpen,
  ]);

  // If the linked Magplant Remote disappears (broken / world changed / unlinked), exit remote mode cleanly
  useEffect(() => {
    if (toolMode === 'magplant_remote' && !hud.activeRemote) {
      setToolMode('fist');
    }
  }, [toolMode, hud.activeRemote]);

  // Keep engine player identity synced
  useEffect(() => {
    engineRef.current?.setPlayerIdentity(actorId, playerName, effectiveRole, avatarColor);
  }, [actorId, playerName, effectiveRole, avatarColor]);

  // Keep engine V2 avatar accessory synced
  useEffect(() => {
    engineRef.current?.setAvatarAccessory(avatarAccessory);
  }, [avatarAccessory]);

  // Persist & silently sync V3.7 wearables, VFX quality & camera zoom to engine
  useEffect(() => {
    try {
      window.localStorage.setItem(
        'gv_wearables_v1',
        JSON.stringify({ owned: ownedWearables, equipped: equippedGear })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [ownedWearables, equippedGear]);

  useEffect(() => {
    engineRef.current?.setEquippedGear(equippedGear);
  }, [equippedGear]);

  // Persist & sync Supporter / Super Supporter tier (localStorage keeps Firestore rules intact)
  useEffect(() => {
    try {
      window.localStorage.setItem('gv_supporter_tier_v1', supporterTier);
    } catch {
      // ignore storage quota errors
    }
    engineRef.current?.setSupporterTier(supporterTier);
  }, [supporterTier]);

  useEffect(() => {
    engineRef.current?.setVfxQuality(vfxQuality);
  }, [vfxQuality]);

  useEffect(() => {
    engineRef.current?.setCameraZoom(cameraZoom);
  }, [cameraZoom]);

  // Keep engine tool synced
  useEffect(() => {
    engineRef.current?.setTool(toolMode, selectedBlockId);
  }, [toolMode, selectedBlockId]);

  // Fetch public Express API auth status once on startup
  const refreshAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status');
      if (res.ok) {
        const data = (await res.json()) as AuthServerStatus;
        setAuthStatus(data);
      }
    } catch {
      // Ignore transient startup network errors
    }
  }, []);

  useEffect(() => {
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  // Debounced player progress save to Firestore (>= 2s, skips if signed out)
  const schedulePlayerCloudSave = useCallback(() => {
    if (!firebaseUserRef.current) return;
    if (playerSaveTimerRef.current) window.clearTimeout(playerSaveTimerRef.current);
    playerSaveTimerRef.current = window.setTimeout(() => {
      const u = firebaseUserRef.current;
      if (!u) return;
      void saveCloudPlayerProgress(u.uid, {
        displayName: playerNameRef.current,
        gems: gemsRef.current,
        level: levelRef.current,
        xp: xpRef.current,
        currentWorld: currentWorldNameRef.current,
        avatarColor: avatarColorRef.current,
        backpack: backpackRef.current,
      }).catch(() => {});
    }, 2200);
  }, []);

  // Debounced RLE world save to Firestore (>= 1.6s, never on every tick)
  const scheduleWorldCloudSave = useCallback((world: WorldData) => {
    localWorldCacheRef.current.set(world.name, world);
    if (!firebaseUserRef.current) return;
    if (worldSaveTimerRef.current) window.clearTimeout(worldSaveTimerRef.current);
    worldSaveTimerRef.current = window.setTimeout(() => {
      const u = firebaseUserRef.current;
      if (!u || !world.dirty) return;
      world.dirty = false;
      void saveCloudWorld(world, u.uid).catch(() => {
        world.dirty = true;
      });
    }, 1600);
  }, []);

  // Audit logger forwarding to server vault and/or Firestore
  const recordAudit = useCallback((action: string, detail: string) => {
    const token = vaultTokenRef.current;
    if (token) {
      void fetch('/api/commands/audit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action, detail }),
      }).catch(() => {});
    }
    const u = firebaseUserRef.current;
    if (u) {
      void appendCloudAuditLog(u.uid, playerNameRef.current, action, detail).catch(() => {});
    }
  }, []);

  // Mount isolated 60Hz Canvas2D Game Engine ONCE
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const firstWorld = generateWorld(initialWorldName, 'guest_local', 'GuestBuilder');
    // Allow immediate local sandbox punching/building in initial preset world
    firstWorld.isLocked = false;
    localWorldCacheRef.current.set(firstWorld.name, firstWorld);

    const engine = new GrowVaultEngine(canvas, firstWorld, {
      onHudUpdate: (snapshot) => {
        currentWorldNameRef.current = snapshot.worldName;
        setHud(snapshot);
      },
      onGainGems: (amount) => {
        const mult = activeServerRef.current?.gemMultiplier ?? 1;
        const scaled = mult > 1 ? Math.max(1, Math.round(amount * mult)) : amount;
        setGems((prev) => prev + scaled);
        setXp((prev) => {
          const next = prev + amount;
          const nextLvl = Math.min(200, 1 + Math.floor(next / 250));
          setLevel(nextLvl);
          return next;
        });
        schedulePlayerCloudSave();
      },
      onGainBlock: (blockId, amount) => {
        setBackpack((prev) => addToBackpack(prev, blockId, amount).slots);
        schedulePlayerCloudSave();
      },
      onConsumeSelectedBlock: (blockId) => {
        const have = getItemCount(backpackRef.current, blockId);
        if (have <= 0) {
          setToolMode('fist');
          setSelectedBlockId(null);
          return false;
        }
        const { slots } = removeFromBackpack(backpackRef.current, blockId, 1);
        backpackRef.current = slots;
        setBackpack(slots);
        if (getItemCount(slots, blockId) === 0) {
          setToolMode('fist');
          setSelectedBlockId(null);
        }
        schedulePlayerCloudSave();
        return true;
      },
      onWorldModified: (world) => {
        scheduleWorldCloudSave(world);
      },
      onWorldLockedByBlock: (world, blockName) => {
        pushChat(
          `${blockName} dipasang! World ${world.name} sekarang dikunci oleh ${world.ownerName}.`,
          'success'
        );
        recordAudit('WORLD_LOCKED', `Mengunci world ${world.name} dengan ${blockName}`);
      },
      onSystemMessage: (text, kind) => {
        pushChat(text, kind);
      },
      onFishCatch: (ev) => {
        setFishCatchBanner(ev);
        if (fishCatchTimerRef.current) window.clearTimeout(fishCatchTimerRef.current);
        fishCatchTimerRef.current = window.setTimeout(() => {
          setFishCatchBanner((cur) => (cur?.id === ev.id ? null : cur));
        }, ev.durationMs);

        if (ev.globalAnnounce && (ev.tier === 'legendary' || ev.tier === 'mythic')) {
          const tierTag = ev.tier === 'mythic' ? 'MYTHIC' : 'LEGENDARY';
          const worldLabel = ev.worldName ?? currentWorldNameRef.current ?? 'START';
          const bonusDef = ev.bonusBlockId ? getBlock(ev.bonusBlockId) : null;
          const bonusSuffix = bonusDef ? ` +${ev.bonusBlockCount ?? 1}x ${bonusDef.name}` : '';
          pushChat(
            `[${tierTag}] ${playerNameRef.current} mendapatkan ikan legendaris ${ev.name} (${ev.weight} lb, R${ev.rarity}) di world ${worldLabel}! (+${ev.gemsReward.toLocaleString('id-ID')} Gems${bonusSuffix})`,
            'global',
            playerNameRef.current,
            undefined,
            tierTag
          );
          showBroadcastBannerRef.current(
            ev.tier,
            playerNameRef.current,
            `mendapatkan ikan legendaris ${ev.name} (${ev.weight} lb, R${ev.rarity}) di world ${worldLabel}!`,
            ev.fishId,
            7500
          );
        }
      },
      onGainWearable: (wearableId) => {
        const item = getWearable(wearableId);
        if (!item) return;
        const alreadyOwned = ownedWearablesRef.current.includes(item.id);
        if (!alreadyOwned) {
          const nextOwned = [...ownedWearablesRef.current, item.id];
          ownedWearablesRef.current = nextOwned;
          setOwnedWearables(nextOwned);
          const fx = getEquipDramaticEffect(item.rarity);
          soundEngine.play(fx.soundName);
          engineRef.current?.showPlayerFloatingText(`GEAR BARU: ${item.name}!`, '#FDE047');
          pushChat(
            `PANEN GEAR BARU: ${item.name} (R${item.rarity})! Buka Wardrobe (/gear) untuk memakai.`,
            'success'
          );
        } else {
          const bonusGems = Math.max(30, Math.round((item.costGems || 120) * 0.25));
          const nextGems = gemsRef.current + bonusGems;
          gemsRef.current = nextGems;
          setGems(nextGems);
          soundEngine.play('gem');
          engineRef.current?.showPlayerFloatingText(
            `+${bonusGems.toLocaleString('id-ID')} Gems [GEAR]`,
            '#6EE7B7'
          );
          pushChat(
            `Panen ${item.name} (sudah dimiliki) -> konversi +${bonusGems.toLocaleString('id-ID')} Gems!`,
            'success'
          );
          schedulePlayerCloudSave();
        }
      },
      onInspectTile: (tx, ty, fgId, bgId) => {
        const eng = engineRef.current;
        const w = eng?.getWorld();
        const editable = w
          ? canEditWorld(effectiveRoleRef.current, actorIdRef.current, {
              isLocked: w.isLocked,
              ownerId: w.ownerId,
            })
          : true;

        const fgDef = fgId ? getBlock(fgId) : null;

        // Interactive Display Box (#19) & Mannequin (#96, #145) Showcase Editor
        if (isDisplayBoxBlock(fgId) && eng) {
          const box = eng.getDisplayBoxAt(tx, ty);
          const canManageBox =
            editable ||
            hasMinRole(effectiveRoleRef.current, 'admin') ||
            box.ownerId === actorIdRef.current;
          setChatOpen(false);
          setInventoryDrawerOpen(false);
          setEditingDisplayBox({ box, canEdit: canManageBox });
          soundEngine.play('command');
          return;
        }

        // Tackle Box (#143) quick-equips best owned Fishing Rod!
        if (fgId === 143) {
          const curHand = getWearable(equippedGearRef.current.hand);
          if (curHand?.subtype !== 'rod') {
            const bestRod =
              ownedWearablesRef.current.includes('rod_mythic')
                ? 'rod_mythic'
                : ownedWearablesRef.current.includes('rod_gold')
                ? 'rod_gold'
                : 'rod_wood';
            toggleEquipWearableRef.current(bestRod);
          } else {
            setToolMode('rod');
            setSelectedBlockId(null);
            soundEngine.play('command');
          }
          pushChat('Tackle Box dibuka! Pancingan [R] aktif — klik blok Air (#36) untuk memancing.', 'success');
          return;
        }

        // Magplant 5000 (#146 / #5638) & GAUT (#147 Gaia's Beacon / #148 Unstable Tesseract) Inspector
        if (
          (isMagplantBlock(fgId) || isGaiaBeaconBlock(fgId) || isUnstableTesseractBlock(fgId)) &&
          eng
        ) {
          const machine = eng.getCollectorAt(tx, ty);
          const canManageMachine =
            editable ||
            hasMinRole(effectiveRoleRef.current, 'admin') ||
            machine.ownerId === actorIdRef.current;
          setChatOpen(false);
          setInventoryDrawerOpen(false);
          setEditingCollector({
            machine,
            allMachines: eng.listWorldCollectors(),
            canEdit: canManageMachine,
          });
          soundEngine.play('command');
          return;
        }

        // V2.01 Interactive Wrench [E] Lock Editor (Small/Big/Huge/Builder/WL/DL/BGL/Emerald/Royal)
        if (fgDef?.isLock && eng) {
          const lk = eng.getLockAt(tx, ty);
          if (lk) {
            const isLockOwner =
              hasMinRole(effectiveRoleRef.current, 'admin') ||
              lk.ownerId === actorIdRef.current ||
              lk.ownerName.toLowerCase() === playerNameRef.current.toLowerCase();
            setChatOpen(false);
            setInventoryDrawerOpen(false);
            setEditingLock({ lock: lk, canEdit: isLockOwner });
            soundEngine.play('command');
            return;
          }
        }

        // V2.01 Interactive Wrench [E] Door / Portal Editor (1x1 block doors)
        if (fgDef?.isDoor && fgId !== 17 && eng) {
          setChatOpen(false);
          setInventoryDrawerOpen(false);
          setEditingDoor({ door: eng.getDoorAt(tx, ty), blockId: fgId, canEdit: editable });
          soundEngine.play('command');
          return;
        }

        // Interactive Sign Board (#18) & Bulletin Board (#94)
        if ((fgId === 18 || fgId === 94) && eng) {
          setChatOpen(false);
          setEditingSign({ tx, ty, text: eng.getSignText(tx, ty), canEdit: editable });
          soundEngine.play('command');
          return;
        }
        if (fgId === 56 && eng && w) {
          if (!editable) {
            soundEngine.play('error');
            pushChat('World terkunci: hanya pemilik/Admin yang bisa mengganti cuaca.', 'warning');
            return;
          }
          const idx = WEATHER_CYCLE.indexOf(w.theme);
          const nextTheme = WEATHER_CYCLE[(idx + 1) % WEATHER_CYCLE.length];
          eng.setWorldTheme(nextTheme);
          soundEngine.play('command');
          pushChat(`Weather Machine mengubah tema langit ${w.name} → ${nextTheme.toUpperCase()}.`, 'success');
          return;
        }
        if (fgId === 52 || fgId === 95) {
          setChatOpen(false);
          setInventoryInitialTab('vault');
          setActiveModal('inventory');
          soundEngine.play('command');
          return;
        }
        if (fgId === 50 || fgId === 92 || fgId === 144) {
          setChatOpen(false);
          setInventoryInitialTab('shop');
          setActiveModal('inventory');
          soundEngine.play('command');
          return;
        }
        if (fgId === 155) {
          setChatOpen(false);
          setInventoryInitialTab('avatar');
          setActiveModal('inventory');
          soundEngine.play('command');
          return;
        }
        if (fgId === 149 && eng && w) {
          const st = eng.inspectWorldStats();
          pushChat(
            `[Growscan 9000] ${w.name}: ${st.solidBlocks} blok · ${st.trees} pohon · ${st.doors} pintu · ${st.locks} lock · ${st.drops} floating drop (RLE ${st.rleBytes}B/${st.rawBytes}B).`,
            'success'
          );
          soundEngine.play('command');
          return;
        }
        if (fgId === 150) {
          const roll = Math.floor(Math.random() * 6) + 1;
          pushChat(`[DICE] ${playerNameRef.current} melempar Dice Block -> ${roll}!`, 'system');
          soundEngine.play('gem');
          return;
        }
        if (fgId === 151) {
          const spin = Math.floor(Math.random() * 37);
          pushChat(`[ROULETTE] ${playerNameRef.current} memutar Roulette Wheel -> ${spin}!`, 'system');
          soundEngine.play('gem');
          return;
        }
        if (fgId === 152) {
          const notes = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
          pushChat(`[NOTE] Piano Note Block memainkan nada ${notes[(tx + ty) % notes.length]}!`, 'system');
          soundEngine.play('gem');
          return;
        }
        if (fgId === 154 && w) {
          pushChat(`[HEART] Heart Monitor: Pemilik ${w.ownerName} · Status: ONLINE · World ${w.name}.`, 'success');
          soundEngine.play('command');
          return;
        }
        if (isSeedId(fgId) && eng) {
          const info = eng.getTreeInfo(tx, ty);
          const parent = getBlock(info.blockId);
          const pct = Math.round(info.progress * 100);
          const isGearTree = isGearSeedId(fgId);
          const badge = isGearTree ? ' [GEAR TREE]' : info.spliced ? ' [SPLICED]' : '';
          const treeLabel = isGearTree
            ? `${(parent?.name ?? 'Gear').replace(/ Seed$/, '')} Tree`
            : `${parent?.name ?? 'Growtopia'} Tree`;
          const status =
            info.stage === 'mature'
              ? isGearTree
                ? 'MATANG (panen untuk buka Gear / bonus Gems!)'
                : `MATANG (${info.fruitCount} buah siap panen!)`
              : `${info.stage === 'sprout' ? 'Tunas' : 'Benih'} ${pct}% · sisa ${info.remainingText}`;
          pushChat(`${treeLabel}${badge} (${tx},${ty}) · ${status}`, 'system');
          return;
        }
        if (fgId === 32 && eng) {
          const info = eng.getTreeInfo(tx, ty);
          const pct = Math.round(info.progress * 100);
          const label =
            info.stage === 'mature'
              ? 'MATANG (siap panen +18 Gem & extra sapling!)'
              : info.stage === 'sprout'
              ? `Tunas (${pct}%)`
              : `Benih (${pct}%)`;
          pushChat(`Gem Sapling (${tx},${ty}) · Status: ${label}`, 'system');
          return;
        }

        const bgDef = bgId ? getBlock(bgId) : null;
        const parts: string[] = [`Tile (${tx},${ty})`];
        if (fgDef) parts.push(`FG: ${fgDef.name} [#${fgDef.id} · ${fgDef.folder}/ · R${fgDef.rarity}]`);
        if (bgDef) parts.push(`BG: ${bgDef.name} [#${bgDef.id} · ${bgDef.folder}/]`);
        if (!fgDef && !bgDef) parts.push('Kosong (Udara)');
        pushChat(parts.join(' · '), 'system');
      },
      onEnterDoor: (door, isMainDoor) => {
        if (isMainDoor) {
          setChatOpen(false);
          setInventoryDrawerOpen(false);
          setActiveModal('worlds');
          return;
        }
        const parsed = parseDoorDestination(door.destination);
        if (parsed.kind === 'none') {
          pushChat(
            `Pintu "${door.label || 'Door'}" belum memiliki tujuan. Pakai Wrench [E] untuk mengatur Destination!`,
            'warning'
          );
          return;
        }
        if (parsed.kind === 'same_world') {
          const ok = engineRef.current?.teleportToDoorId(parsed.targetId);
          if (ok) {
            pushChat(`Teleport ke pintu :${parsed.targetId}.`, 'success');
          } else {
            pushChat(`Door ID :${parsed.targetId} tidak ditemukan di world ini.`, 'warning');
          }
          return;
        }
        void visitWorldRef.current(parsed.worldName, parsed.targetId);
      },
      onInteractNpc: (npc) => {
        setChatOpen(false);
        setInventoryDrawerOpen(false);
        setActiveNpc(npc);
        soundEngine.play('command');
      },
      onTileDelta: (tx, ty, fg, bg) => {
        realtimeRef.current?.sendTileUpdate(tx, ty, fg, bg);
      },
    });

    engineRef.current = engine;
    if (initialAutostart) {
      document.body.dataset.state = 'playing';
      engine.setPhase('playing');
    }

    return () => {
      if (worldSaveTimerRef.current) window.clearTimeout(worldSaveTimerRef.current);
      if (playerSaveTimerRef.current) window.clearTimeout(playerSaveTimerRef.current);
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Real-time WebSocket Private Server Hub client
  useEffect(() => {
    const validNpcKinds = new Set<NpcKind>(['merchant', 'helper', 'bot', 'guard', 'farmer']);
    const client = new GrowVaultRealtimeClient({
      onStatusChange: (status, latency) => {
        setWsStatus(status);
        if (typeof latency === 'number') setWsLatencyMs(latency);
        if (status === 'disconnected') {
          setRemotePeersCount(0);
          engineRef.current?.clearRemotePlayers();
        }
      },
      onJoined: (data) => {
        setActiveServer(data.server);
        engineRef.current?.setServerModifiers(data.server.gemMultiplier, data.server.speedMultiplier);
        engineRef.current?.clearRemotePlayers();
        for (const delta of data.deltas) {
          engineRef.current?.applyRemoteTileDelta(delta.tx, delta.ty, delta.fg, delta.bg);
        }
        for (const peer of data.peers) {
          engineRef.current?.upsertRemotePlayer(peer);
        }
        setRemotePeersCount(data.peers.length);
        const key = `${data.server.code}:${data.worldName}`;
        if (joinedServerMotdRef.current !== key) {
          joinedServerMotdRef.current = key;
          pushChat(
            `[SERVER ${data.server.code}] ${data.server.name} · ${data.server.gemMultiplier}x Gems · ${data.server.motd}`,
            'success'
          );
        }
      },
      onPeerJoin: (peer) => {
        engineRef.current?.upsertRemotePlayer(peer);
        setRemotePeersCount((c) => c + 1);
        pushChat(`${peer.name} masuk ke world ini.`, 'system');
      },
      onPeerMove: (peer) => {
        engineRef.current?.upsertRemotePlayer(peer);
      },
      onPeerLeave: (id, name) => {
        engineRef.current?.removeRemotePlayer(id);
        setRemotePeersCount((c) => Math.max(0, c - 1));
        pushChat(`${name} keluar dari world.`, 'system');
      },
      onTileUpdate: (tx, ty, fg, bg) => {
        engineRef.current?.applyRemoteTileDelta(tx, ty, fg, bg);
      },
      onChat: (msg) => {
        if (msg.id && msg.id === client.selfId) return;
        pushChat(msg.text, 'chat', msg.sender, msg.role);
        if (msg.id) {
          engineRef.current?.showRemotePlayerChat(msg.id, msg.text);
        }
      },
      onBotSpawn: (payload) => {
        const k = validNpcKinds.has(payload.kind as NpcKind) ? (payload.kind as NpcKind) : 'bot';
        const npc = engineRef.current?.spawnCustomNpc(k, payload.name, payload.tx);
        if (npc) {
          pushChat(`[BOT] ${npc.name} muncul di world${payload.by ? ` (oleh ${payload.by})` : ''}.`, 'system');
        }
      },
      onServerSettings: (server) => {
        setActiveServer(server);
        engineRef.current?.setServerModifiers(server.gemMultiplier, server.speedMultiplier);
      },
      onServerClosed: (code) => {
        pushChat(`Private server ${code} ditutup. Kembali ke OFFICIAL.`, 'warning');
        setServerCode('OFFICIAL');
        setServerPasscode(undefined);
        joinedServerMotdRef.current = '';
      },
      onError: (message) => {
        pushChat(`[SERVER] ${message}`, 'error');
      },
    });
    realtimeRef.current = client;
    return () => {
      client.disconnect();
      realtimeRef.current = null;
    };
  }, [pushChat]);

  // Keep WebSocket room synced with active server & world while playing
  useEffect(() => {
    if (phase !== 'playing') return;
    const client = realtimeRef.current;
    if (!client) return;
    const st = engineRef.current?.getPlayerNetState();
    client.connectAndJoin({
      serverCode,
      worldName: hud.worldName,
      name: playerName,
      role: effectiveRole,
      avatarColor,
      accessory: avatarAccessory,
      passcode: serverPasscode,
      x: st?.x ?? 0,
      y: st?.y ?? 0,
    });
  }, [phase, serverCode, serverPasscode, hud.worldName, playerName, effectiveRole, avatarColor, avatarAccessory]);

  // Throttled 10Hz position broadcast while playing
  useEffect(() => {
    if (phase !== 'playing') return;
    const id = window.setInterval(() => {
      const client = realtimeRef.current;
      const eng = engineRef.current;
      if (!client || !client.connected || !eng) return;
      const st = eng.getPlayerNetState();
      const sig = `${Math.round(st.x)},${Math.round(st.y)},${Math.round(st.vx)},${Math.round(st.vy)},${st.facing},${st.punching ? 1 : 0}`;
      if (sig === lastMoveSentRef.current) return;
      lastMoveSentRef.current = sig;
      client.sendMove(st);
    }, 100);
    return () => window.clearInterval(id);
  }, [phase]);

  const handleJoinServer = useCallback(
    (code: string, passcode?: string) => {
      const cleaned = code.trim().toUpperCase();
      if (!cleaned) return;
      joinedServerMotdRef.current = '';
      setServerCode(cleaned);
      setServerPasscode(passcode);
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        if (cleaned === 'OFFICIAL') url.searchParams.delete('server');
        else url.searchParams.set('server', cleaned);
        window.history.replaceState({}, '', url.toString());
      }
      pushChat(`Menghubungkan ke server ${cleaned}...`, 'system');
    },
    [pushChat]
  );

  const handleSpawnBot = useCallback(
    (kind: NpcKind, name?: string) => {
      const eng = engineRef.current;
      if (!eng) return;
      const st = eng.getPlayerNetState();
      const tx = Math.floor(st.x / 32) + 2;
      if (realtimeRef.current?.connected) {
        realtimeRef.current.sendSpawnBot(kind, name, tx);
      } else {
        const npc = eng.spawnCustomNpc(kind, name, tx);
        pushChat(`[BOT] ${npc.name} muncul di dekatmu.`, 'success');
      }
      soundEngine.play('command');
    },
    [pushChat]
  );

  const handleClearCustomBots = useCallback(() => {
    const removed = engineRef.current?.clearCustomNpcs() ?? 0;
    pushChat(
      removed > 0 ? `${removed} bot tambahan dibersihkan.` : 'Tidak ada bot tambahan untuk dibersihkan.',
      'system'
    );
  }, [pushChat]);

  const handleClaimNpcReward = useCallback(
    (npc: NpcActor) => {
      if (claimedNpcIds.includes(npc.id)) return;
      const nextClaimed = [...claimedNpcIds, npc.id];
      setClaimedNpcIds(nextClaimed);
      try {
        window.localStorage.setItem(getNpcRewardStorageKey(), JSON.stringify(nextClaimed));
      } catch {
        // ignore storage failures
      }
      const mult = activeServerRef.current?.gemMultiplier ?? 1;
      const rewardGems = Math.max(1, Math.round(npc.rewardGems * mult));
      setGems((prev) => prev + rewardGems);
      if (npc.rewardBlockId) {
        const qty = npc.rewardBlockCount ?? 1;
        setBackpack((prev) => addToBackpack(prev, npc.rewardBlockId!, qty).slots);
        const def = getBlock(npc.rewardBlockId);
        pushChat(
          `[NPC] ${npc.name} memberimu +${rewardGems.toLocaleString('id-ID')} Gems & ${qty}x ${def?.name ?? 'Item'}!`,
          'success'
        );
      } else {
        pushChat(
          `[NPC] ${npc.name} memberimu +${rewardGems.toLocaleString('id-ID')} Gems!`,
          'success'
        );
      }
      soundEngine.play('gem');
      schedulePlayerCloudSave();
    },
    [claimedNpcIds, pushChat, schedulePlayerCloudSave]
  );

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setCloudDisplayName(null);
        setCloudRole('player');
        setCloudWorlds([]);
        return;
      }
      try {
        const profile = await ensureCloudPlayerProfile(user);
        setCloudDisplayName(profile.displayName);
        setCloudRole(profile.role);
        setGems(profile.gems);
        setLevel(profile.level);
        setXp(profile.xp);
        setAvatarColor(profile.avatarColor);
        setBackpack(profile.backpack);
        const cloudStorage = await loadCloudVaultStorage(user.uid);
        if (cloudStorage.length > 0) {
          setVault(cloudStorage);
        }
        pushChat(
          `Firebase tersambung sebagai ${profile.displayName} (${ROLE_META[profile.role].label}).`,
          'success'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal memuat profil Firebase.';
        pushChat(`Sinkronisasi Firebase: ${msg.slice(0, 120)}`, 'warning');
      }
    });
    return unsub;
  }, [pushChat]);

  // Live onSnapshot sync on active world ONLY when Firebase auth is ready & signed in
  const activeWorldName = hud.worldName;
  useEffect(() => {
    if (!authReady || !firebaseUser?.uid || !activeWorldName) return;
    const unsub = subscribeToCloudWorld(
      activeWorldName,
      (remoteWorld) => {
        localWorldCacheRef.current.set(remoteWorld.name, remoteWorld);
        engineRef.current?.updateWorldTilesExternal(remoteWorld);
      },
      () => {
        // Non-existent or private world stays cleanly on local cache
      }
    );
    return unsub;
  }, [authReady, firebaseUser?.uid, activeWorldName]);

  const handleRefreshCloudWorlds = useCallback(async () => {
    if (!firebaseUser) return;
    setLoadingCloudWorlds(true);
    try {
      const list = await listPublicCloudWorlds(20);
      setCloudWorlds(list);
    } catch {
      pushChat('Gagal memuat daftar world dari Firestore.', 'warning');
    } finally {
      setLoadingCloudWorlds(false);
    }
  }, [firebaseUser, pushChat]);

  useEffect(() => {
    if ((activeModal === 'worlds' || (phase === 'title' && titleStage === 'world_select')) && firebaseUser) {
      void handleRefreshCloudWorlds();
    }
  }, [activeModal, phase, titleStage, firebaseUser, handleRefreshCloudWorlds]);

  const handleStartGame = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    document.body.dataset.state = 'playing';
    setPhase('playing');
    setActiveModal(null);
    engineRef.current?.setPhase('playing');
    canvasRef.current?.focus();
    soundEngine.play('command');
  }, []);

  const recordRecentWorld = useCallback((worldName: string) => {
    setRecentWorlds((prev) => {
      const next = [worldName, ...prev.filter((w) => w !== worldName)].slice(0, 8);
      try {
        window.localStorage.setItem('gv_recent_worlds_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const handleVisitWorld = useCallback(
    async (rawName: string, targetDoorId?: string) => {
      const clean = sanitizeWorldName(rawName);
      if (!clean) return;
      const engine = engineRef.current;
      if (!engine) return;

      // Save current world into local cache first
      const prev = engine.getWorld();
      localWorldCacheRef.current.set(prev.name, prev);
      recordRecentWorld(clean);

      // Prefer Firebase cloud copy if signed in
      if (firebaseUserRef.current) {
        try {
          const remote = await loadCloudWorld(clean);
          if (remote) {
            localWorldCacheRef.current.set(remote.name, remote);
            engine.loadWorld(remote);
            if (targetDoorId) engine.teleportToDoorId(targetDoorId);
            pushChat(`Memasuki world cloud ${remote.name} (Pemilik: ${remote.ownerName}).`, 'success');
            schedulePlayerCloudSave();
            return;
          }
        } catch {
          // Fallback to local generation if not yet stored or unavailable
        }
      }

      let nextWorld = localWorldCacheRef.current.get(clean);
      if (!nextWorld) {
        nextWorld = generateWorld(clean, actorId, playerName);
        nextWorld.isLocked = false;
        localWorldCacheRef.current.set(clean, nextWorld);
      }
      engine.loadWorld(nextWorld);
      if (targetDoorId) engine.teleportToDoorId(targetDoorId);
      soundEngine.play('command');
      pushChat(`Memasuki world ${nextWorld.name}.`, 'system');
      schedulePlayerCloudSave();
    },
    [actorId, playerName, pushChat, recordRecentWorld, schedulePlayerCloudSave]
  );

  const visitWorldRef = useRef(handleVisitWorld);
  visitWorldRef.current = handleVisitWorld;

  const handleManualSave = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    const world = engine.getWorld();
    localWorldCacheRef.current.set(world.name, world);

    if (!firebaseUser) {
      pushChat(
        `World ${world.name} disimpan di memori sesi. Login Google di menu [K] untuk simpan permanen ke Firebase.`,
        'warning'
      );
      soundEngine.play('command');
      return;
    }

    try {
      await Promise.all([
        saveCloudWorld(world, firebaseUser.uid),
        saveCloudPlayerProgress(firebaseUser.uid, {
          displayName: playerName,
          gems,
          level,
          xp,
          currentWorld: world.name,
          avatarColor,
          backpack,
        }),
      ]);
      world.dirty = false;
      soundEngine.play('gem');
      pushChat(`World ${world.name} & inventory berhasil disinkronkan ke Firebase!`, 'success');
    } catch {
      soundEngine.play('error');
      pushChat('Gagal menyimpan ke Firebase. Cek koneksi atau kepemilikan World Lock.', 'error');
    }
  }, [firebaseUser, playerName, gems, level, xp, avatarColor, backpack, pushChat]);

  const handleGiveBlock = useCallback(
    (blockId: number, amount: number) => {
      const def = getBlock(blockId);
      if (!def) return;
      setBackpack((prev) => addToBackpack(prev, blockId, amount).slots);
      soundEngine.play('gem');
      pushChat(`+${amount}x ${def.name} ditambahkan ke backpack.`, 'success');
      recordAudit('GIVE_ITEM', `+${amount}x ${def.code}`);
      schedulePlayerCloudSave();
    },
    [pushChat, recordAudit, schedulePlayerCloudSave]
  );

  const handleBuyOffer = useCallback(
    (offerId: string) => {
      const res = buyShopOffer(offerId, gemsRef.current, backpackRef.current);
      if (!res.ok) {
        soundEngine.play('error');
        pushChat(res.reason || 'Pembelian gagal.', 'warning');
        return;
      }
      gemsRef.current = res.gems;
      backpackRef.current = res.backpack;
      setGems(res.gems);
      setBackpack(res.backpack);
      soundEngine.play('gem');
      pushChat(
        `Berhasil membeli ${res.offer?.name} (-${res.offer?.costGems} Gem). Item masuk ke backpack!`,
        'success'
      );
      recordAudit('SHOP_PURCHASE', `${res.offer?.id} (${res.offer?.costGems} gems)`);
      schedulePlayerCloudSave();
    },
    [pushChat, recordAudit, schedulePlayerCloudSave]
  );

  const handleBuyGearSeed = useCallback(
    (wearableId: string) => {
      const res = buyGearSeed(wearableId, gemsRef.current, backpackRef.current, 1);
      if (!res.ok) {
        soundEngine.play('error');
        pushChat(res.reason || 'Gagal membeli seed gear.', 'warning');
        return;
      }
      gemsRef.current = res.gems;
      backpackRef.current = res.backpack;
      setGems(res.gems);
      setBackpack(res.backpack);
      soundEngine.play('gem');
      pushChat(
        `Berhasil membeli 1x ${res.wearable?.name} Seed (-${(res.costGems ?? 0).toLocaleString('id-ID')} Gems). Tanam di atas blok untuk menumbuhkan Gear!`,
        'success'
      );
      recordAudit('SHOP_GEAR_SEED', `${wearableId}_seed (${res.costGems ?? 0} gems)`);
      schedulePlayerCloudSave();
    },
    [pushChat, recordAudit, schedulePlayerCloudSave]
  );

  const handleBuySupporter = useCallback(
    (target: 'supporter' | 'super_supporter') => {
      const cost = getSupporterUpgradeCost(supporterTierRef.current, target);
      if (cost === null) {
        pushChat('Status Supporter tersebut sudah aktif di akunmu.', 'system');
        return;
      }
      if (gemsRef.current < cost) {
        soundEngine.play('error');
        pushChat(
          `Gems tidak cukup untuk ${target === 'super_supporter' ? 'Super Supporter' : 'Supporter'} (butuh ${cost.toLocaleString('id-ID')}, saldo ${gemsRef.current.toLocaleString('id-ID')}).`,
          'warning'
        );
        return;
      }
      const nextGems = gemsRef.current - cost;
      gemsRef.current = nextGems;
      supporterTierRef.current = target;
      setGems(nextGems);
      setSupporterTier(target);
      engineRef.current?.setSupporterTier(target);
      soundEngine.play(
        target === 'super_supporter' ? 'equip_mythic' : getEquipDramaticEffect(60).soundName
      );
      if (target === 'super_supporter') {
        engineRef.current?.showPlayerFloatingText('SUPER SUPPORTER [SS] AKTIF!', '#FDE047');
        pushChat(
          `Selamat! Kamu sekarang SUPER SUPPORTER [SS] (-${cost.toLocaleString('id-ID')} Gems)! Bonus aktif: Nickname BESAR emas berkilau + Trash dapat 50% Rarity Gems!`,
          'success'
        );
      } else {
        engineRef.current?.showPlayerFloatingText('SUPPORTER [SUP] AKTIF!', '#7DD3FC');
        pushChat(
          `Selamat! Kamu sekarang SUPPORTER [SUP] (-${cost.toLocaleString('id-ID')} Gems)! Bonus aktif: Trash item non-lock dapat 25% Rarity Gems!`,
          'success'
        );
      }
      recordAudit('BUY_SUPPORTER', `${target} (${cost} gems)`);
      schedulePlayerCloudSave();
    },
    [pushChat, recordAudit, schedulePlayerCloudSave]
  );

  const handleConvertLock = useCallback(
    (kind: LockConversionKind) => {
      const res = convertLockCurrency(kind, backpackRef.current);
      if (!res.ok) {
        soundEngine.play('error');
        pushChat(res.message, 'warning');
        return;
      }
      backpackRef.current = res.backpack;
      setBackpack(res.backpack);
      soundEngine.play('lock');
      pushChat(res.message, 'success');
      schedulePlayerCloudSave();
    },
    [pushChat, schedulePlayerCloudSave]
  );

  const handleExportBackup = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const world = engine.getWorld();
    const raw = serializeWorldBackup(world, engine.getSigns());
    const blob = new Blob([raw], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${world.name}.gvworld.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    soundEngine.play('command');
    pushChat(`Backup RLE ${world.name}.gvworld.json berhasil diunduh.`, 'success');
  }, [pushChat]);

  const handleImportBackup = useCallback(
    (rawJson: string): { ok: boolean; message: string } => {
      const engine = engineRef.current;
      if (!engine) return { ok: false, message: 'Engine belum siap.' };
      const parsed = parseWorldBackup(rawJson);
      if (!parsed.ok) {
        soundEngine.play('error');
        pushChat(`Impor backup gagal: ${parsed.error}`, 'error');
        return { ok: false, message: parsed.error };
      }
      const imported = parsed.world;
      localWorldCacheRef.current.set(imported.name, imported);
      engine.loadWorld(imported);
      engine.setSigns(parsed.signs);
      soundEngine.play('lock');
      const msg = `World ${imported.name} (${imported.width}×${imported.height}) berhasil dimuat dari backup RLE.`;
      pushChat(msg, 'success');
      recordAudit('WORLD_IMPORT', imported.name);
      return { ok: true, message: msg };
    },
    [pushChat, recordAudit]
  );

  const handleRevokeAllSessions = useCallback(async () => {
    if (!vaultTokenRef.current) {
      pushChat('Login akun Owner Vault terlebih dahulu untuk mencabut semua sesi.', 'warning');
      return;
    }
    try {
      const res = await fetch('/api/auth/revoke-all', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${vaultTokenRef.current}`,
        },
        body: JSON.stringify({ scope: 'all' }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushChat(data.error || 'Gagal mencabut semua sesi.', 'error');
        return;
      }
      if (data.token && data.account) {
        setVaultToken(data.token);
        setVaultAccount(data.account);
      }
      pushChat('Darurat selesai: semua sesi aktif di server dicabut & token Owner dirotasi.', 'warning');
    } catch {
      pushChat('Gagal menghubungi endpoint /api/auth/revoke-all.', 'error');
    }
  }, [pushChat]);

  const handleRenderMinimap = useCallback((canvas: HTMLCanvasElement) => {
    engineRef.current?.renderMinimap(canvas);
  }, []);

  const handleOpenUiModal = useCallback(
    (
      modal: 'inventory' | 'vault' | 'splice' | 'shop' | 'avatar' | 'assets' | 'worlds' | 'security'
    ) => {
      setChatOpen(false);
      setInventoryDrawerOpen(false);
      if (modal === 'shop' || modal === 'vault' || modal === 'splice' || modal === 'avatar') {
        setInventoryInitialTab(modal);
        setActiveModal('inventory');
      } else if (modal === 'inventory') {
        setActiveModal(null);
        setInventoryDrawerOpen(true);
      } else {
        if (modal === 'security') {
          setSecurityModalPreset({ tab: 'auth', authMode: 'login' });
        }
        setActiveModal(modal);
      }
    },
    []
  );

  const handleToggleEquipWearable = useCallback(
    (id: string) => {
      const item = getWearable(id);
      if (!item) return;
      if (!ownedWearables.includes(id)) {
        pushChat(`Kamu belum memiliki ${item.name}. Beli dulu di tab Gear & Avatar!`, 'warning');
        return;
      }
      const already = equippedGear[item.slot] === id;
      const next: EquippedGear = { ...equippedGear };
      if (already) {
        delete next[item.slot];
        setEquippedGear(next);
        soundEngine.play('unequip');
        if (item.subtype === 'rod') {
          engineRef.current?.cancelFishing();
          setToolMode('fist');
          setSelectedBlockId(null);
        }
        engineRef.current?.setEquippedGear(next, null);
        pushChat(`Melepas ${item.name}.`, 'system');
      } else {
        next[item.slot] = id;
        setEquippedGear(next);
        engineRef.current?.setEquippedGear(next, id);
        if (item.subtype === 'rod') {
          setToolMode('rod');
          setSelectedBlockId(null);
        }
        const fx = getEquipDramaticEffect(item.rarity);
        if (fx.announceInChat) {
          pushChat(
            `[${fx.tier.toUpperCase()}] ${playerName} mengenakan ${item.name}!`,
            'success'
          );
        } else {
          pushChat(`Memakai ${item.name}.`, 'system');
        }
      }
    },
    [equippedGear, ownedWearables, playerName, pushChat]
  );

  equippedGearRef.current = equippedGear;
  ownedWearablesRef.current = ownedWearables;
  toggleEquipWearableRef.current = handleToggleEquipWearable;

  const handleBuyWearable = useCallback(
    (id: string) => {
      const res = buyWearableItem(id, gems, ownedWearables);
      if (!res.ok || !res.item) {
        pushChat(res.error || 'Gagal membeli gear.', 'error');
        soundEngine.play('error');
        return;
      }
      setGems(res.gems);
      setOwnedWearables(res.ownedIds);
      const nextEq: EquippedGear = { ...equippedGear, [res.item.slot]: res.item.id };
      setEquippedGear(nextEq);
      engineRef.current?.setEquippedGear(nextEq, res.item.id);
      if (res.item.subtype === 'rod') {
        setToolMode('rod');
        setSelectedBlockId(null);
      }
      pushChat(
        `Berhasil membeli & memakai ${res.item.name} (-${res.item.costGems.toLocaleString('id-ID')} Gems)!`,
        'success'
      );
      schedulePlayerCloudSave();
    },
    [equippedGear, gems, ownedWearables, pushChat, schedulePlayerCloudSave]
  );

  const handleUnlockAllWearables = useCallback(() => {
    const allIds = getAllWearableIds();
    setOwnedWearables(allIds);
    soundEngine.play('equip_mythic');
    pushChat(`Semua ${allIds.length} item Gear, Rod, Wing & Ances telah dibuka!`, 'success');
  }, [pushChat]);

  const handleTouchChange = useCallback(
    (patch: { left?: boolean; right?: boolean; jump?: boolean; down?: boolean; action?: boolean }) => {
      engineRef.current?.setTouchInput(patch);
    },
    []
  );

  const showBroadcastBanner = useCallback(
    (
      scope: 'sb' | 'mod' | 'server' | 'legendary' | 'mythic',
      sender: string,
      text: string,
      fishId?: string,
      durationMs: number = 5500
    ) => {
      setBroadcastBanner({ scope, sender, text, fishId });
      if (broadcastTimerRef.current !== null) {
        window.clearTimeout(broadcastTimerRef.current);
      }
      broadcastTimerRef.current = window.setTimeout(() => {
        setBroadcastBanner(null);
        broadcastTimerRef.current = null;
      }, durationMs);
    },
    []
  );
  showBroadcastBannerRef.current = showBroadcastBanner;

  const handleDropItem = useCallback(
    (blockId: number, amount: number) => {
      const def = getBlock(blockId);
      const { slots, removed } = removeFromBackpack(backpackRef.current, blockId, amount);
      if (removed <= 0) {
        pushChat(`Item ${def?.name ?? `#${blockId}`} tidak ada di backpack.`, 'warning');
        return;
      }
      backpackRef.current = slots;
      setBackpack(slots);
      if (selectedBlockId === blockId && getItemCount(slots, blockId) === 0) {
        setToolMode('fist');
        setSelectedBlockId(null);
      }
      engineRef.current?.dropItemFromPlayer(blockId, removed);
      schedulePlayerCloudSave();
    },
    [pushChat, schedulePlayerCloudSave, selectedBlockId]
  );

  const handleTrashItem = useCallback(
    (blockId: number, amount: number) => {
      const def = getBlock(blockId);
      const { slots, removed } = removeFromBackpack(backpackRef.current, blockId, amount);
      if (removed <= 0) {
        pushChat(`Item ${def?.name ?? `#${blockId}`} tidak ada di backpack.`, 'warning');
        return;
      }
      backpackRef.current = slots;
      setBackpack(slots);
      if (selectedBlockId === blockId && getItemCount(slots, blockId) === 0) {
        setToolMode('fist');
        setSelectedBlockId(null);
      }
      const tier = supporterTierRef.current;
      const refund = computeTrashGemRefund(def, removed, tier);
      if (refund > 0) {
        const nextGems = gemsRef.current + refund;
        gemsRef.current = nextGems;
        setGems(nextGems);
        soundEngine.play('gem');
        const tierLabel = tier === 'super_supporter' ? 'SUPER SUPPORTER' : 'SUPPORTER';
        engineRef.current?.showPlayerFloatingText(
          `+${refund.toLocaleString('id-ID')} Gems [TRASH]`,
          '#6EE7B7'
        );
        pushChat(
          `Trash ${removed}x ${def?.name ?? blockId} -> +${refund.toLocaleString('id-ID')} Gems [${tierLabel}]!`,
          'success'
        );
      } else if (def?.isLock) {
        soundEngine.play('break');
        pushChat(
          `Dibuang: ${removed}x ${def.name} (0 Gems · Blok Lock tidak menghasilkan Gems).`,
          'system'
        );
      } else {
        soundEngine.play('break');
        pushChat(
          `Dibuang: ${removed}x ${def?.name ?? blockId} (0 Gems · Upgrade Supporter di Toko Gem untuk dapat Gems saat Trash).`,
          'system'
        );
      }
      schedulePlayerCloudSave();
    },
    [pushChat, schedulePlayerCloudSave, selectedBlockId]
  );

  const handleSubmitChat = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text) return;

      if (!text.startsWith('/')) {
        if (engineRef.current?.getModFlags().muted) {
          pushChat('Mulutmu sedang ditutup Duct Tape (/mute). Gunakan /unmute atau /heal (staff).', 'warning');
          soundEngine.play('error');
          return;
        }
        pushChat(text, 'chat', playerName, effectiveRole, undefined, supporterTierRef.current);
        engineRef.current?.showSpeechBubble(text);
        realtimeRef.current?.sendChat(text);
        soundEngine.play('place');
        return;
      }

      if (text.toLowerCase().startsWith('/spawnbot')) {
        const parts = text.split(/\s+/);
        const rawKind = (parts[1] || 'bot').toLowerCase();
        const allowed: NpcKind[] = ['merchant', 'helper', 'bot', 'guard', 'farmer'];
        const kind: NpcKind = allowed.includes(rawKind as NpcKind) ? (rawKind as NpcKind) : 'bot';
        const botName = parts.slice(2).join(' ').trim().slice(0, 20) || undefined;
        pushChat(text, 'command');
        handleSpawnBot(kind, botName);
        return;
      }

      pushChat(text, 'command');
      const engine = engineRef.current;
      const world = engine?.getWorld();
      const result = parseAndExecuteCommand(text, {
        actorName: playerName,
        actorId,
        role: effectiveRole,
        worldName: world?.name ?? hud.worldName,
        worldOwnerId: world?.ownerId ?? actorId,
        worldWidth: world?.width ?? 64,
        worldHeight: world?.height ?? 36,
        gems,
      });

      for (const line of result.lines) {
        pushChat(line, result.ok ? 'system' : 'error');
      }

      if (!result.ok) {
        soundEngine.play('error');
        return;
      }

      soundEngine.play('command');
      if (result.auditAction && result.auditDetail) {
        recordAudit(result.auditAction, result.auditDetail);
      }

      const eff = result.effect;
      switch (eff.type) {
        case 'give':
          setBackpack((prev) => addToBackpack(prev, eff.blockId, eff.amount).slots);
          schedulePlayerCloudSave();
          break;
        case 'gems':
          setGems((prev) => (eff.mode === 'add' ? prev + eff.amount : eff.amount));
          soundEngine.play('gem');
          schedulePlayerCloudSave();
          break;
        case 'tp':
          engine?.teleportToTile(eff.tileX, eff.tileY);
          break;
        case 'spawn':
          engine?.respawnPlayer();
          break;
        case 'world':
          void handleVisitWorld(eff.worldName);
          break;
        case 'lock':
          engine?.setWorldLock(eff.locked, actorId, playerName);
          soundEngine.play('lock');
          break;
        case 'theme':
          engine?.setWorldTheme(eff.theme);
          break;
        case 'clear_world':
          engine?.clearWorldSurface();
          break;
        case 'save_cloud':
          void handleManualSave();
          break;
        case 'toggle_minimap':
          setShowMinimap((v) => !v);
          break;
        case 'export_world':
          handleExportBackup();
          break;
        case 'convert_lock':
          handleConvertLock(eff.kind);
          break;
        case 'skin':
          setAvatarColor(eff.hex);
          schedulePlayerCloudSave();
          break;
        case 'kickall':
          void handleRevokeAllSessions();
          break;
        case 'open_modal':
          handleOpenUiModal(eff.modal);
          break;
        case 'setrole': {
          if (!vaultToken) {
            pushChat('Login akun Vault terlebih dahulu untuk mengubah role server.', 'warning');
            break;
          }
          try {
            const res = await fetch('/api/roles/assign', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${vaultToken}`,
              },
              body: JSON.stringify({ username: eff.username, role: eff.role }),
            });
            const data = await res.json();
            pushChat(
              res.ok
                ? `Role ${eff.username} berhasil diubah menjadi ${ROLE_META[eff.role].label}.`
                : data.error || 'Gagal mengubah role.',
              res.ok ? 'success' : 'error'
            );
          } catch {
            pushChat('Gagal menghubungi API role.', 'error');
          }
          break;
        }
        case 'ban': {
          if (!vaultToken) {
            pushChat('Login akun Vault terlebih dahulu untuk ban/unban pemain.', 'warning');
            break;
          }
          try {
            const res = await fetch('/api/roles/ban', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${vaultToken}`,
              },
              body: JSON.stringify({ username: eff.username, banned: eff.banned }),
            });
            const data = await res.json();
            pushChat(
              res.ok
                ? `${eff.username} ${eff.banned ? 'diblokir' : 'dibuka blokirnya'}.`
                : data.error || 'Gagal memperbarui status ban.',
              res.ok ? 'success' : 'error'
            );
          } catch {
            pushChat('Gagal menghubungi API moderasi.', 'error');
          }
          break;
        }
        case 'ipban': {
          if (!vaultToken) {
            pushChat('Login akun Vault terlebih dahulu untuk IP ban/unban di server.', 'warning');
            break;
          }
          try {
            const res = await fetch('/api/security/ip-ban', {
              method: eff.banned ? 'POST' : 'DELETE',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${vaultToken}`,
              },
              body: JSON.stringify(
                eff.banned ? { ip: eff.ip, reason: `IP ban via command oleh ${playerName}` } : { ip: eff.ip }
              ),
            });
            const data = await res.json();
            pushChat(
              res.ok
                ? `IP ${eff.ip} ${eff.banned ? 'berhasil diblokir permanen' : 'dibuka blokirnya'}.`
                : data.error || 'Gagal memperbarui status IP ban.',
              res.ok ? 'success' : 'error'
            );
          } catch {
            pushChat('Gagal menghubungi API /api/security/ip-ban.', 'error');
          }
          break;
        }
        case 'give_bundle':
          setBackpack((prev) => {
            let next = prev;
            for (const item of eff.items) {
              next = addToBackpack(next, item.blockId, item.amount).slots;
            }
            return next;
          });
          soundEngine.play('gem');
          schedulePlayerCloudSave();
          break;
        case 'drop_item':
          handleDropItem(eff.blockId, eff.amount);
          break;
        case 'trash_item':
          handleTrashItem(eff.blockId, eff.amount);
          break;
        case 'emote':
          engine?.triggerEmote(eff.emote, eff.speech);
          break;
        case 'broadcast':
          showBroadcastBanner(eff.scope, playerName, eff.text);
          soundEngine.play('lock');
          break;
        case 'toggle_mod_flag': {
          const active = engine?.toggleModFlag(eff.flag) ?? false;
          pushChat(
            `Mode /${eff.flag} sekarang ${active ? 'AKTIF' : 'NONAKTIF'}.`,
            active ? 'success' : 'system'
          );
          break;
        }
        case 'set_speed':
          engine?.setSpeedMultiplier(eff.multiplier);
          break;
        case 'grow_all': {
          const grown = engine?.growAllTrees() ?? 0;
          pushChat(
            grown > 0
              ? `${grown} pohon di ${world?.name ?? hud.worldName} sekarang matang siap panen!`
              : 'Tidak ada pohon yang ditanam di world ini.',
            grown > 0 ? 'success' : 'warning'
          );
          break;
        }
        case 'clear_drops': {
          const removed = engine?.clearAllDrops() ?? 0;
          pushChat(`${removed} floating drop dibersihkan.`, 'success');
          break;
        }
        case 'clear_chat':
          setChatMessages([
            {
              id: `cc_${Date.now()}`,
              sender: 'SYSTEM',
              text: 'Layar chat dibersihkan. Ketik /help atau /emotes.',
              kind: 'system',
              timestamp: Date.now(),
            },
          ]);
          break;
        case 'fill_bg': {
          const n = engine?.fillBackgroundUpper(eff.blockId) ?? 0;
          pushChat(`Mengisi ${n} tile dinding atas dengan ${eff.blockName}.`, 'success');
          break;
        }
        case 'setspawn': {
          const pos = engine?.setSpawnAtPlayer();
          if (pos) {
            pushChat(`Spawn baru ditetapkan di (${pos.tx}, ${pos.ty}).`, 'success');
          }
          break;
        }
        case 'unlockall': {
          const unlocked = engine?.unlockAllLocks() ?? 0;
          pushChat(`World dibuka & ${unlocked} proteksi area lock dilepas.`, 'warning');
          soundEngine.play('lock');
          break;
        }
        case 'nuke_world':
          engine?.setWorldLock(true, actorId, playerName);
          engine?.respawnPlayer();
          showBroadcastBanner('mod', playerName, `World ${world?.name ?? hud.worldName} di-NUKE darurat!`);
          soundEngine.play('lock');
          break;
        case 'inspect_world': {
          const st = engine?.inspectWorldStats();
          if (st) {
            pushChat(
              `[Growscan] Blok: ${st.solidBlocks} · Pohon: ${st.trees} · Pintu: ${st.doors} · Lock: ${st.locks} · Drop: ${st.drops} · RLE ${st.rleBytes}B/${st.rawBytes}B.`,
              'success'
            );
          }
          break;
        }
        case 'heal':
          engine?.healPlayer();
          break;
        case 'kill_self':
          engine?.killPlayer('Menyerah (/kill)');
          break;
        case 'equip_rod': {
          const curHand = getWearable(equippedGear.hand);
          if (curHand?.subtype !== 'rod') {
            const bestRod =
              ownedWearables.includes('rod_mythic')
                ? 'rod_mythic'
                : ownedWearables.includes('rod_gold')
                ? 'rod_gold'
                : 'rod_wood';
            handleToggleEquipWearable(bestRod);
          } else {
            setToolMode('rod');
            setSelectedBlockId(null);
          }
          break;
        }
        case 'give_gear': {
          if (eff.targetId === 'all') {
            handleUnlockAllWearables();
          } else {
            const targetItem = getWearable(eff.targetId);
            if (!targetItem) {
              pushChat(`ID gear "${eff.targetId}" tidak ditemukan. Coba /givegear all.`, 'warning');
            } else {
              setOwnedWearables((prev) =>
                prev.includes(targetItem.id) ? prev : [...prev, targetItem.id]
              );
              const nextEq: EquippedGear = { ...equippedGear, [targetItem.slot]: targetItem.id };
              setEquippedGear(nextEq);
              engine?.setEquippedGear(nextEq, targetItem.id);
              pushChat(`Membuka & memakai ${targetItem.name}!`, 'success');
            }
          }
          break;
        }
        case 'set_supporter': {
          supporterTierRef.current = eff.tier;
          setSupporterTier(eff.tier);
          engine?.setSupporterTier(eff.tier);
          soundEngine.play(eff.tier === 'super_supporter' ? 'equip_mythic' : 'command');
          if (eff.tier === 'super_supporter') {
            engine?.showPlayerFloatingText('SUPER SUPPORTER [SS]!', '#FDE047');
          } else if (eff.tier === 'supporter') {
            engine?.showPlayerFloatingText('SUPPORTER [SUP]!', '#7DD3FC');
          }
          break;
        }
        case 'nick':
          setCustomNick(eff.displayName);
          break;
        case 'mod_action': {
          const selfMatch =
            eff.target.toLowerCase() === playerName.toLowerCase() ||
            eff.target.toLowerCase() === 'me' ||
            eff.target.toLowerCase() === 'self' ||
            eff.target.toLowerCase() === (vaultAccount?.username?.toLowerCase() ?? '');
          if (eff.action === 'mute' && selfMatch) {
            engine?.setModFlags({ muted: true });
          } else if (eff.action === 'unmute' && selfMatch) {
            engine?.setModFlags({ muted: false });
          } else if (eff.action === 'freeze' && selfMatch) {
            engine?.setModFlags({ frozen: true });
          } else if (eff.action === 'unfreeze' && selfMatch) {
            engine?.setModFlags({ frozen: false });
          } else if (eff.action === 'curse' && selfMatch) {
            engine?.setModFlags({ cursed: true });
          } else if (eff.action === 'uncurse' && selfMatch) {
            engine?.setModFlags({ cursed: false });
          } else if (eff.action === 'kick' && selfMatch) {
            engine?.respawnPlayer();
          } else if (eff.action === 'warn') {
            showBroadcastBanner('mod', playerName, `WARN ${eff.target}: ${eff.reason ?? ''}`);
          }
          break;
        }
        case 'none':
          break;
      }
    },
    [
      actorId,
      effectiveRole,
      equippedGear,
      gems,
      handleConvertLock,
      handleDropItem,
      handleExportBackup,
      handleManualSave,
      handleOpenUiModal,
      handleRevokeAllSessions,
      handleToggleEquipWearable,
      handleTrashItem,
      handleUnlockAllWearables,
      handleVisitWorld,
      hud.worldName,
      ownedWearables,
      playerName,
      pushChat,
      recordAudit,
      schedulePlayerCloudSave,
      showBroadcastBanner,
      vaultAccount?.username,
      vaultToken,
    ]
  );

  // Global keyboard shortcuts (title handshake, HUD tools, modals, pause)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';

      // Title screen flow: Enter or Space on splash opens Growtopia Log On / Connect flow
      if (phase === 'title') {
        if (!activeModal && !inInput && titleStage === 'splash' && (e.code === 'Enter' || e.code === 'Space')) {
          e.preventDefault();
          setTitleStage(vaultAccount || firebaseUser ? 'connecting' : 'login');
        } else if (activeModal && e.code === 'Escape') {
          e.preventDefault();
          setActiveModal(null);
        } else if (!activeModal && e.code === 'Escape' && titleStage !== 'splash') {
          e.preventDefault();
          setTitleStage('splash');
        }
        return;
      }

      if (e.code === 'Escape') {
        if (editingCollector) {
          e.preventDefault();
          setEditingCollector(null);
          return;
        }
        if (editingDisplayBox) {
          e.preventDefault();
          setEditingDisplayBox(null);
          return;
        }
        if (editingLock) {
          e.preventDefault();
          setEditingLock(null);
          return;
        }
        if (editingDoor) {
          e.preventDefault();
          setEditingDoor(null);
          return;
        }
        if (editingSign) {
          e.preventDefault();
          setEditingSign(null);
          return;
        }
        if (chatOpen) {
          e.preventDefault();
          setChatOpen(false);
          return;
        }
        if (inventoryDrawerOpen) {
          e.preventDefault();
          setInventoryDrawerOpen(false);
          return;
        }
        if (activeModal) {
          e.preventDefault();
          setActiveModal(null);
          return;
        }
        e.preventDefault();
        setPhase((p) => (p === 'paused' ? 'playing' : 'paused'));
        return;
      }

      if (inInput) return;

      if (phase === 'paused') {
        if (e.code === 'KeyP') {
          e.preventDefault();
          setPhase('playing');
        }
        return;
      }

      // Active playing shortcuts
      if (e.key === '/' || (e.code === 'Enter' && !activeModal)) {
        e.preventDefault();
        setActiveModal(null);
        setInventoryDrawerOpen(false);
        setChatPrefill(e.key === '/' ? '/' : '');
        setChatOpen(true);
        return;
      }

      if (e.code === 'KeyI') {
        e.preventDefault();
        if (activeModal === 'inventory') {
          setActiveModal(null);
        } else {
          setActiveModal(null);
          setInventoryDrawerOpen((v) => !v);
        }
      } else if (e.code === 'KeyB') {
        e.preventDefault();
        setInventoryDrawerOpen(false);
        setActiveModal((m) => (m === 'assets' ? null : 'assets'));
      } else if (e.code === 'KeyG') {
        e.preventDefault();
        setInventoryDrawerOpen(false);
        setActiveModal((m) => (m === 'worlds' ? null : 'worlds'));
      } else if (e.code === 'KeyK') {
        e.preventDefault();
        setInventoryDrawerOpen(false);
        setActiveModal((m) => (m === 'security' ? null : 'security'));
      } else if (e.code === 'KeyN' && !activeModal) {
        e.preventDefault();
        setShowMinimap((v) => !v);
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        setMuted(soundEngine.toggleMute());
      } else if (e.code === 'KeyP' && !activeModal) {
        e.preventDefault();
        setPhase('paused');
      } else if (e.code === 'KeyF' && !activeModal) {
        setToolMode('fist');
        setSelectedBlockId(null);
      } else if (e.code === 'KeyE' && !activeModal) {
        setToolMode('wrench');
        setSelectedBlockId(null);
      } else if (e.code === 'KeyT' && !activeModal && hud.activeRemote) {
        setToolMode((cur) => (cur === 'magplant_remote' ? 'fist' : 'magplant_remote'));
        setSelectedBlockId(null);
      } else if (e.code === 'KeyR' && !activeModal) {
        if (engineRef.current?.getActiveFishing()?.state === 'bite') {
          engineRef.current.strikeFishing();
        } else {
          const curHand = getWearable(equippedGearRef.current.hand);
          if (curHand?.subtype === 'rod') {
            toggleEquipWearableRef.current(curHand.id);
          } else {
            const bestRod =
              ownedWearablesRef.current.includes('rod_mythic')
                ? 'rod_mythic'
                : ownedWearablesRef.current.includes('rod_gold')
                ? 'rod_gold'
                : 'rod_wood';
            toggleEquipWearableRef.current(bestRod);
          }
        }
      } else if (!activeModal && e.code.startsWith('Digit')) {
        const num = Number(e.code.replace('Digit', ''));
        if (num >= 1 && num <= 8) {
          const slot = backpackRef.current[num - 1];
          if (slot) {
            setToolMode('block');
            setSelectedBlockId(slot.blockId);
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    phase,
    titleStage,
    vaultAccount,
    firebaseUser,
    activeModal,
    editingSign,
    editingLock,
    editingDoor,
    editingDisplayBox,
    editingCollector,
    hud.activeRemote,
    inventoryDrawerOpen,
    chatOpen,
    handleStartGame,
  ]);

  // Inventory & Vault handlers
  const handleDepositVault = (blockId: number, amount: number) => {
    const res = depositToVault(backpack, vault, blockId, amount);
    if (res.moved <= 0) return;
    setBackpack(res.backpack);
    setVault(res.vault);
    if (selectedBlockId === blockId && getItemCount(res.backpack, blockId) === 0) {
      setToolMode('fist');
      setSelectedBlockId(null);
    }
    soundEngine.play('place');
    if (firebaseUser) {
      const nextSlot = res.vault.find((v) => v.blockId === blockId) ?? null;
      void upsertCloudVaultSlot(firebaseUser.uid, nextSlot, blockId).catch(() => {});
      schedulePlayerCloudSave();
    }
  };

  const handleWithdrawVault = (blockId: number, amount: number) => {
    const res = withdrawFromVault(backpack, vault, blockId, amount);
    if (res.moved <= 0) return;
    setBackpack(res.backpack);
    setVault(res.vault);
    soundEngine.play('gem');
    if (firebaseUser) {
      const nextSlot = res.vault.find((v) => v.blockId === blockId) ?? null;
      void upsertCloudVaultSlot(firebaseUser.uid, nextSlot, blockId).catch(() => {});
      schedulePlayerCloudSave();
    }
  };

  const handlePinToHotbar = (blockId: number) => {
    setBackpack((prev) => {
      const idx = prev.findIndex((s) => s.blockId === blockId);
      if (idx <= 0) return prev;
      const copy = [...prev];
      const [picked] = copy.splice(idx, 1);
      copy.unshift(picked);
      return copy;
    });
    setToolMode('block');
    setSelectedBlockId(blockId);
    soundEngine.play('command');
  };

  const handleSortBackpack = (mode: InventorySortMode) => {
    setBackpack((prev) => sortBackpack(prev, mode));
  };

  const handleCraftSplice = (recipeId: string) => {
    const res = craftSpliceRecipe(backpack, recipeId);
    if (!res.ok) {
      soundEngine.play('error');
      pushChat(res.message, 'warning');
      return;
    }
    setBackpack(res.slots);
    soundEngine.play('lock');
    pushChat(res.message, 'success');
    schedulePlayerCloudSave();
  };

  const handleGoogleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      soundEngine.play('lock');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login Google dibatalkan.';
      pushChat(`Login Google gagal: ${msg.slice(0, 90)}`, 'warning');
    }
  };

  const handleGoogleSignOut = async () => {
    await signOut(auth);
    pushChat('Koneksi akun Google / Firebase diputus.', 'system');
  };

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0E222E]">
      {/* Isolated Full-Viewport 60Hz Canvas2D Mount */}
      <div className="fixed inset-0 z-0">
        <canvas
          ref={canvasRef}
          tabIndex={0}
          data-testid="game-canvas"
          aria-label={`Canvas world sandbox ${hud.worldName}`}
          className="block w-full h-full outline-none cursor-crosshair touch-none"
        />
      </div>

      {/* Title -> Classic Growtopia Log On -> Connecting -> Full-Screen World Select */}
      {phase === 'title' && titleStage !== 'world_select' && (
        <TitleOverlay
          stage={titleStage}
          onChangeStage={setTitleStage}
          onConnectReady={() => setTitleStage('world_select')}
          onOpenFullSecurity={(tab = 'auth') => {
            setSecurityModalPreset({ tab, authMode: 'login' });
            setActiveModal('security');
          }}
          onOpenAppHub={(tab = 'servers') => {
            setNativeAppInitialTab(tab);
            setActiveModal('native_app');
          }}
          playerName={playerName}
          onSetGuestName={(name) => setCustomNick(name)}
          signedInRole={effectiveRole}
          authStatus={authStatus}
          vaultAccount={vaultAccount}
          firebaseEmail={firebaseUser?.email ?? null}
          firebaseDisplayName={firebaseUser?.displayName ?? null}
          onVaultSessionChange={(token, account) => {
            setVaultToken(token);
            setVaultAccount(account);
            if (account?.role === 'owner') {
              setAvatarColor('#D97706');
            }
          }}
          onRefreshAuthStatus={refreshAuthStatus}
          onGoogleSignIn={handleGoogleSignIn}
          onNotify={(msg, kind) => pushChat(msg, kind)}
        />
      )}

      {phase === 'title' && titleStage === 'world_select' && (
        <WorldBrowserModal
          mode="fullscreen"
          hud={hud}
          gems={gems}
          playerName={playerName}
          role={effectiveRole}
          supporterTier={supporterTier}
          recentWorlds={recentWorlds}
          isCloudSynced={Boolean(firebaseUser)}
          cloudWorlds={cloudWorlds}
          loadingCloud={loadingCloudWorlds}
          onRenderMinimap={handleRenderMinimap}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          onClose={() => handleStartGame()}
          onBackToTitle={() => setTitleStage('splash')}
          onOpenAuth={() => {
            setSecurityModalPreset({ tab: 'auth', authMode: 'login' });
            setActiveModal('security');
          }}
          onVisitWorld={(name) => {
            void handleVisitWorld(name);
            handleStartGame();
          }}
          onSaveCurrentWorld={() => void handleManualSave()}
          onRefreshCloudWorlds={() => void handleRefreshCloudWorlds()}
        />
      )}

      {/* Active Gameplay HUD + Growtopia Pull-Up Inventory Drawer + Portrait/Landscape Touch */}
      {phase === 'playing' && (
        <HudOverlay
          hud={hud}
          playerName={playerName}
          role={effectiveRole}
          gems={gems}
          isCloudSynced={Boolean(firebaseUser)}
          isVaultSignedIn={Boolean(vaultAccount)}
          muted={muted}
          toolMode={toolMode}
          selectedBlockId={selectedBlockId}
          backpack={backpack}
          inventoryExpanded={inventoryDrawerOpen}
          onToggleInventoryExpanded={() => setInventoryDrawerOpen((v) => !v)}
          onDropItem={handleDropItem}
          onTrashItem={handleTrashItem}
          onDepositQuick={handleDepositVault}
          onEnterNearbyDoor={() => {
            engineRef.current?.tryEnterNearbyDoor();
          }}
          chatMessages={chatMessages}
          chatOpen={chatOpen}
          chatPrefill={chatPrefill}
          onConsumeChatPrefill={() => setChatPrefill('')}
          onSetChatOpen={setChatOpen}
          onSubmitChat={(t) => void handleSubmitChat(t)}
          onSelectTool={(m, id) => {
            setToolMode(m);
            setSelectedBlockId(id);
          }}
          onOpenModal={handleOpenUiModal}
          onToggleMute={() => setMuted(soundEngine.toggleMute())}
          onPause={() => setPhase('paused')}
          showMinimap={showMinimap}
          onToggleMinimap={() => setShowMinimap((v) => !v)}
          onRenderMinimap={handleRenderMinimap}
          onTouchChange={handleTouchChange}
          broadcastBanner={broadcastBanner}
          fishCatchBanner={fishCatchBanner}
          onDismissFishCatch={() => setFishCatchBanner(null)}
          onStrikeFishing={() => engineRef.current?.strikeFishing()}
          onCancelFishing={() => engineRef.current?.cancelFishing()}
          ownedWearables={ownedWearables}
          equippedGear={equippedGear}
          onToggleEquipWearable={handleToggleEquipWearable}
          touchMode={touchMode}
          onChangeTouchMode={setTouchMode}
          supporterTier={supporterTier}
        />
      )}

      {/* Iconic Growtopia Action Menu (Respawn, Settings, Create GrowID, Exit World, Close) */}
      {phase === 'paused' && (
        <PauseModal
          hud={hud}
          gems={gems}
          displayName={playerName}
          role={effectiveRole}
          isGuest={!firebaseUser && !vaultAccount}
          isCloudSynced={Boolean(firebaseUser)}
          muted={muted}
          showMinimap={showMinimap}
          touchMode={touchMode}
          vfxQuality={vfxQuality}
          cameraZoom={cameraZoom}
          onToggleMute={() => setMuted(soundEngine.toggleMute())}
          onToggleMinimap={() => setShowMinimap((v) => !v)}
          onChangeTouchMode={setTouchMode}
          onChangeVfxQuality={setVfxQuality}
          onChangeCameraZoom={setCameraZoom}
          onRespawn={() => {
            engineRef.current?.respawnPlayer(true);
            setPhase('playing');
          }}
          onCreateGrowId={() => {
            setSecurityModalPreset({
              tab: 'auth',
              authMode: !firebaseUser && !vaultAccount ? 'register' : 'login',
            });
            setPhase('playing');
            setActiveModal('security');
          }}
          onOpenGear={() => {
            setPhase('playing');
            setInventoryInitialTab('avatar');
            setActiveModal('inventory');
          }}
          onOpenTermuxGuide={() => {
            setSecurityModalPreset({ tab: 'termux', authMode: 'login' });
            setPhase('playing');
            setActiveModal('security');
          }}
          onOpenNativeApp={() => {
            setNativeAppInitialTab('servers');
            setPhase('playing');
            setActiveModal('native_app');
          }}
          onExitWorld={() => {
            setActiveModal(null);
            setInventoryDrawerOpen(false);
            setEditingSign(null);
            setEditingLock(null);
            setEditingDoor(null);
            setEditingDisplayBox(null);
            setEditingCollector(null);
            if (toolMode === 'magplant_remote') setToolMode('fist');
            setFishCatchBanner(null);
            setChatOpen(false);
            setTitleStage('world_select');
            setPhase('title');
          }}
          onSaveCloud={() => void handleManualSave()}
          onReturnTitle={() => {
            setActiveModal(null);
            setInventoryDrawerOpen(false);
            setEditingSign(null);
            setEditingLock(null);
            setEditingDoor(null);
            setEditingDisplayBox(null);
            setEditingCollector(null);
            if (toolMode === 'magplant_remote') setToolMode('fist');
            setFishCatchBanner(null);
            setChatOpen(false);
            setTitleStage('splash');
            setPhase('title');
          }}
          onClose={() => setPhase('playing')}
        />
      )}

      {/* Inventory, Vault Storage, Splice, Gem Store & Gear/Avatar Wardrobe Modal */}
      {activeModal === 'inventory' && (
        <InventoryModal
          backpack={backpack}
          vault={vault}
          gems={gems}
          selectedBlockId={selectedBlockId}
          initialTab={inventoryInitialTab}
          playerName={playerName}
          avatarColor={avatarColor}
          avatarAccessory={avatarAccessory}
          role={effectiveRole}
          supporterTier={supporterTier}
          ownedWearables={ownedWearables}
          equippedGear={equippedGear}
          onToggleEquipWearable={handleToggleEquipWearable}
          onBuyWearable={handleBuyWearable}
          onBuyGearSeed={handleBuyGearSeed}
          onBuySupporter={handleBuySupporter}
          onDropItem={handleDropItem}
          onTrashItem={handleTrashItem}
          onUnlockAllWearables={handleUnlockAllWearables}
          onClose={() => setActiveModal(null)}
          onEquipBlock={(id) => {
            handlePinToHotbar(id);
          }}
          onPinToHotbar={handlePinToHotbar}
          onDeposit={handleDepositVault}
          onWithdraw={handleWithdrawVault}
          onSortBackpack={handleSortBackpack}
          onCraftSplice={handleCraftSplice}
          onBuyOffer={handleBuyOffer}
          onConvertLock={handleConvertLock}
          onChangeAvatarColor={(hex) => {
            setAvatarColor(hex);
            schedulePlayerCloudSave();
          }}
          onChangeAvatarAccessory={(acc) => setAvatarAccessory(acc)}
        />
      )}

      {/* Organized Block Asset Folder Explorer */}
      {activeModal === 'assets' && (
        <AssetExplorerModal
          role={effectiveRole}
          hud={hud}
          onClose={() => setActiveModal(null)}
          onGiveBlock={handleGiveBlock}
        />
      )}

      {/* In-World Quick World Select Overlay (G / World plaque) */}
      {activeModal === 'worlds' && (
        <WorldBrowserModal
          mode="overlay"
          hud={hud}
          gems={gems}
          playerName={playerName}
          role={effectiveRole}
          supporterTier={supporterTier}
          recentWorlds={recentWorlds}
          isCloudSynced={Boolean(firebaseUser)}
          cloudWorlds={cloudWorlds}
          loadingCloud={loadingCloudWorlds}
          onRenderMinimap={handleRenderMinimap}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          onClose={() => setActiveModal(null)}
          onOpenAuth={() => {
            setSecurityModalPreset({ tab: 'auth', authMode: 'login' });
            setActiveModal('security');
          }}
          onVisitWorld={(name) => void handleVisitWorld(name)}
          onSaveCurrentWorld={() => void handleManualSave()}
          onRefreshCloudWorlds={() => void handleRefreshCloudWorlds()}
        />
      )}

      {/* Interactive Sign Board / Bulletin Board Editor (Wrench [E]) */}
      {editingSign && (
        <SignEditModal
          tx={editingSign.tx}
          ty={editingSign.ty}
          initialText={editingSign.text}
          canEdit={editingSign.canEdit}
          onSave={(nextText) => {
            engineRef.current?.setSignText(editingSign.tx, editingSign.ty, nextText);
            soundEngine.play('place');
            pushChat(
              nextText
                ? `Sign Board (${editingSign.tx},${editingSign.ty}) diperbarui: "${nextText}"`
                : `Teks Sign Board (${editingSign.tx},${editingSign.ty}) dihapus.`,
              'success'
            );
          }}
          onClose={() => setEditingSign(null)}
        />
      )}

      {/* V2.01 Growtopia Edit Lock Modal (Wrench [E]) */}
      {editingLock && (
        <LockEditModal
          lock={editingLock.lock}
          canEdit={editingLock.canEdit}
          onSave={(patch) => {
            const updated = engineRef.current?.updateLockConfig(
              editingLock.lock.tx,
              editingLock.lock.ty,
              patch
            );
            if (updated) {
              soundEngine.play('lock');
              pushChat(
                `Lock (${updated.tx},${updated.ty}) disimpan · ${
                  updated.isPublic ? 'Public' : 'Privat'
                } · Access: ${updated.accessList.length} pemain${
                  updated.tiles.length > 0 ? ` · ${updated.tiles.length} tile` : ''
                }.`,
                'success'
              );
            }
          }}
          onClose={() => setEditingLock(null)}
        />
      )}

      {/* V2.01 Growtopia Edit Door / Portal Modal (Wrench [E]) */}
      {editingDoor && (
        <DoorEditModal
          door={editingDoor.door}
          blockId={editingDoor.blockId}
          canEdit={editingDoor.canEdit}
          onSave={(patch) => {
            const saved = engineRef.current?.setDoorConfig(
              editingDoor.door.tx,
              editingDoor.door.ty,
              patch
            );
            if (saved) {
              soundEngine.play('place');
              pushChat(
                `Pintu (${saved.tx},${saved.ty}) disimpan${
                  saved.label ? ` "${saved.label}"` : ''
                }${saved.destination ? ` → ${saved.destination}` : ''}.`,
                'success'
              );
            }
          }}
          onClose={() => setEditingDoor(null)}
        />
      )}

      {/* Interactive Display Box (#19) & Mannequin (#96, #145) Showcase Modal */}
      {editingDisplayBox && (
        <DisplayBoxModal
          box={editingDisplayBox.box}
          backpack={backpack}
          isOwnerOrAdmin={editingDisplayBox.canEdit}
          onSetItem={(blockId, count) => {
            const eng = engineRef.current;
            if (!eng) return;
            const { tx, ty } = editingDisplayBox.box;
            const have = getItemCount(backpackRef.current, blockId);
            if (have < count) {
              soundEngine.play('error');
              pushChat('Item di tas tidak cukup untuk dipajang.', 'error');
              return;
            }
            const prev = eng.takeDisplayBoxItem(tx, ty);
            let nextSlots = removeFromBackpack(backpackRef.current, blockId, count).slots;
            if (prev) {
              nextSlots = addToBackpack(nextSlots, prev.blockId, prev.count).slots;
            }
            backpackRef.current = nextSlots;
            setBackpack(nextSlots);
            if (selectedBlockId === blockId && getItemCount(nextSlots, blockId) === 0) {
              setToolMode('fist');
              setSelectedBlockId(null);
            }
            eng.setDisplayBoxItem(tx, ty, blockId, count);
            const updatedBox = eng.getDisplayBoxAt(tx, ty);
            setEditingDisplayBox({ box: updatedBox, canEdit: editingDisplayBox.canEdit });
            soundEngine.play('place');
            const def = getBlock(blockId);
            pushChat(
              `Display Box (${tx},${ty}) memajang ${def?.name ?? `#${blockId}`} ×${count}!`,
              'success'
            );
            schedulePlayerCloudSave();
          }}
          onTakeItem={() => {
            const eng = engineRef.current;
            if (!eng) return;
            const { tx, ty } = editingDisplayBox.box;
            const taken = eng.takeDisplayBoxItem(tx, ty);
            if (!taken) return;
            const nextSlots = addToBackpack(backpackRef.current, taken.blockId, taken.count).slots;
            backpackRef.current = nextSlots;
            setBackpack(nextSlots);
            const updatedBox = eng.getDisplayBoxAt(tx, ty);
            setEditingDisplayBox({ box: updatedBox, canEdit: editingDisplayBox.canEdit });
            soundEngine.play('gem');
            const def = getBlock(taken.blockId);
            pushChat(
              `Mengambil ${def?.name ?? `#${taken.blockId}`} ×${taken.count} dari Display Box (${tx},${ty}).`,
              'success'
            );
            schedulePlayerCloudSave();
          }}
          onClose={() => setEditingDisplayBox(null)}
        />
      )}

      {/* Magplant 5000 & GAUT (Gaia's Beacon / Unstable Tesseract) Wrench [E] Console */}
      {editingCollector && (
        <CollectorModal
          key={editingCollector.machine.tileKey}
          machine={editingCollector.machine}
          allMachines={editingCollector.allMachines}
          backpack={backpack}
          activeRemoteTileKey={hud.activeRemote?.tileKey ?? null}
          canEdit={editingCollector.canEdit}
          onSelectMachine={(tx, ty) => {
            const eng = engineRef.current;
            if (!eng) return;
            const nextMachine = eng.getCollectorAt(tx, ty);
            const w = eng.getWorld();
            const editable = canEditWorld(effectiveRoleRef.current, actorIdRef.current, {
              isLocked: w.isLocked,
              ownerId: w.ownerId,
            });
            const canManage =
              editable ||
              hasMinRole(effectiveRoleRef.current, 'admin') ||
              nextMachine.ownerId === actorIdRef.current;
            soundEngine.play('command');
            setEditingCollector({
              machine: nextMachine,
              allMachines: eng.listWorldCollectors(),
              canEdit: canManage,
            });
          }}
          onDeposit={(blockId, amount) => {
            const eng = engineRef.current;
            if (!eng) return;
            const have = getItemCount(backpackRef.current, blockId);
            const tryAmt = Math.min(have, Math.max(1, Math.floor(amount)));
            if (tryAmt <= 0) {
              soundEngine.play('error');
              pushChat('Item di tas tidak cukup untuk dimasukkan ke mesin.', 'warning');
              return;
            }
            const { tx, ty } = editingCollector.machine;
            const res = eng.depositCollectorItem(tx, ty, blockId, tryAmt);
            if (!res.ok || res.deposited <= 0) {
              soundEngine.play('error');
              pushChat(res.reason ?? 'Gagal memasukkan item ke mesin.', 'warning');
              return;
            }
            const nextSlots = removeFromBackpack(backpackRef.current, blockId, res.deposited).slots;
            backpackRef.current = nextSlots;
            setBackpack(nextSlots);
            if (selectedBlockId === blockId && getItemCount(nextSlots, blockId) === 0) {
              setToolMode('fist');
              setSelectedBlockId(null);
            }
            setEditingCollector({
              machine: res.machine,
              allMachines: eng.listWorldCollectors(),
              canEdit: editingCollector.canEdit,
            });
            const def = getBlock(blockId);
            soundEngine.play('place');
            pushChat(
              `Memasukkan ${def?.name ?? `#${blockId}`} x${res.deposited.toLocaleString('id-ID')} ke ${getCollectorLabel(res.machine.kind)} (${tx},${ty}).`,
              'success'
            );
            schedulePlayerCloudSave();
          }}
          onWithdraw={(requestedAmount) => {
            const eng = engineRef.current;
            if (!eng) return;
            const machine = eng.getCollectorAt(
              editingCollector.machine.tx,
              editingCollector.machine.ty
            );
            if (!machine.itemBlockId || machine.itemCount <= 0) return;
            const def = getBlock(machine.itemBlockId);
            const itemMaxStack = Math.min(MAX_STACK_BACKPACK, def?.maxStack ?? MAX_STACK_BACKPACK);
            const existingSlot = backpackRef.current.find(
              (s) => s.blockId === machine.itemBlockId
            );
            const bagFreeSpace = existingSlot
              ? Math.max(0, itemMaxStack - existingSlot.count)
              : backpackRef.current.length < MAX_BACKPACK_SLOTS
              ? itemMaxStack
              : 0;
            if (bagFreeSpace <= 0) {
              soundEngine.play('error');
              pushChat(
                `Slot tas untuk ${def?.name ?? `#${machine.itemBlockId}`} sudah penuh (maks ${itemMaxStack}/slot)! Simpan ke Vault terlebih dulu.`,
                'warning'
              );
              return;
            }
            const takeCap = Math.min(requestedAmount, machine.itemCount, bagFreeSpace);
            const res = eng.withdrawCollectorItem(machine.tx, machine.ty, takeCap);
            if (res.taken <= 0 || !res.blockId) return;
            const nextSlots = addToBackpack(backpackRef.current, res.blockId, res.taken).slots;
            backpackRef.current = nextSlots;
            setBackpack(nextSlots);
            setEditingCollector({
              machine: res.machine,
              allMachines: eng.listWorldCollectors(),
              canEdit: editingCollector.canEdit,
            });
            soundEngine.play('gem');
            pushChat(
              `Mengambil ${def?.name ?? `#${res.blockId}`} x${res.taken.toLocaleString('id-ID')} dari ${getCollectorLabel(res.machine.kind)} (${machine.tx},${machine.ty}).`,
              'success'
            );
            schedulePlayerCloudSave();
          }}
          onClearFilter={() => {
            const eng = engineRef.current;
            if (!eng) return;
            const { tx, ty } = editingCollector.machine;
            const res = eng.clearCollectorItemFilter(tx, ty);
            if (!res.ok) {
              soundEngine.play('error');
              pushChat(res.reason ?? 'Tidak bisa reset filter saat mesin masih berisi.', 'warning');
              return;
            }
            soundEngine.play('command');
            setEditingCollector({
              machine: res.machine,
              allMachines: eng.listWorldCollectors(),
              canEdit: editingCollector.canEdit,
            });
            pushChat(`Filter ${getCollectorLabel(res.machine.kind)} (${tx},${ty}) direset.`, 'success');
          }}
          onUpdateSettings={(patch) => {
            const eng = engineRef.current;
            if (!eng) return;
            const updated = eng.updateCollectorSettings(
              editingCollector.machine.tx,
              editingCollector.machine.ty,
              patch
            );
            soundEngine.play('command');
            setEditingCollector({
              machine: updated,
              allMachines: eng.listWorldCollectors(),
              canEdit: editingCollector.canEdit,
            });
          }}
          onToggleEquipRemote={(tileKey) => {
            const eng = engineRef.current;
            if (!eng) return;
            eng.setActiveMagplantRemote(tileKey);
            if (tileKey) {
              setToolMode('magplant_remote');
              setSelectedBlockId(null);
              soundEngine.play('lock');
              pushChat(
                `Magplant Remote aktif! Klik tile untuk menaruh stok atau tekan [T] untuk toggle.`,
                'success'
              );
            } else {
              if (toolMode === 'magplant_remote') setToolMode('fist');
              soundEngine.play('command');
              pushChat('Koneksi Magplant Remote dilepas.', 'system');
            }
          }}
          onClose={() => setEditingCollector(null)}
        />
      )}

      {/* Dual Auth (Encrypted scrypt Vault + Firebase Google), Brute Force, Rate Limit, Roles & Termux */}
      {activeModal === 'security' && (
        <AuthSecurityModal
          key={`${securityModalPreset.tab}-${securityModalPreset.authMode}`}
          initialTab={securityModalPreset.tab}
          initialAuthMode={securityModalPreset.authMode}
          activeRole={effectiveRole}
          authStatus={authStatus}
          vaultToken={vaultToken}
          vaultAccount={vaultAccount}
          firebaseEmail={firebaseUser?.email ?? null}
          firebaseDisplayName={firebaseUser?.displayName ?? null}
          onClose={() => setActiveModal(null)}
          onVaultSessionChange={(token, account) => {
            setVaultToken(token);
            setVaultAccount(account);
            if (account?.role === 'owner') {
              setAvatarColor('#D97706');
            }
          }}
          onRefreshAuthStatus={refreshAuthStatus}
          onGoogleSignIn={handleGoogleSignIn}
          onGoogleSignOut={handleGoogleSignOut}
          onNotify={(msg, kind) => pushChat(msg, kind)}
        />
      )}

      {/* Private Server Hub, App Download & Bot Controls */}
      {activeModal === 'native_app' && (
        <NativeAppModal
          key={nativeAppInitialTab}
          initialTab={nativeAppInitialTab}
          activeServer={activeServer}
          connectionStatus={wsStatus}
          latencyMs={wsLatencyMs}
          onlinePeersCount={remotePeersCount}
          playerName={playerName}
          onJoinServer={handleJoinServer}
          onSpawnBot={handleSpawnBot}
          onClearCustomBots={handleClearCustomBots}
          onNotify={(msg, kind) => pushChat(msg, kind)}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Interactive World NPC Dialogue & Daily Reward Modal */}
      {activeNpc && (
        <NpcModal
          npc={activeNpc}
          rewardClaimed={claimedNpcIds.includes(activeNpc.id)}
          onClaimReward={handleClaimNpcReward}
          onOpenPrivateServer={() => {
            setActiveNpc(null);
            setNativeAppInitialTab('servers');
            setActiveModal('native_app');
          }}
          onOpenCatalog={() => {
            setActiveNpc(null);
            setActiveModal('assets');
          }}
          onClose={() => setActiveNpc(null)}
        />
      )}

      <OfflineIndicator />
    </main>
  );
}
