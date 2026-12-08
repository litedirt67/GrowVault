import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { getBlock, isSeedId } from './assets/blocks/index';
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
import { parseDoorDestination, type DoorConfig } from './game/doors';
import { GrowVaultEngine } from './game/engine';
import {
  addToBackpack,
  craftSpliceRecipe,
  createStarterBackpack,
  createStarterVaultStorage,
  depositToVault,
  getItemCount,
  removeFromBackpack,
  sortBackpack,
  withdrawFromVault,
  type InventorySortMode,
} from './game/inventory';
import type { PlacedLock } from './game/locks';
import { canEditWorld, getRoleRank, hasMinRole, ROLE_META } from './game/roles';
import {
  buyShopOffer,
  convertLockCurrency,
  type AvatarAccessory,
  type LockConversionKind,
} from './game/shop';
import { generateWorld, sanitizeWorldName } from './game/worldGen';
import type {
  ChatMessage,
  GamePhase,
  HudSnapshot,
  InventorySlot,
  Role,
  StorageSlot,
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
import { DoorEditModal } from './components/DoorEditModal';
import { HudOverlay } from './components/HudOverlay';
import { InventoryModal, type InventoryTabKey } from './components/InventoryModal';
import { LockEditModal } from './components/LockEditModal';
import { PauseModal } from './components/PauseModal';
import { SignEditModal } from './components/SignEditModal';
import { TitleOverlay } from './components/TitleOverlay';
import { WorldBrowserModal } from './components/WorldBrowserModal';

type ActiveModal = null | 'inventory' | 'assets' | 'worlds' | 'security';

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

export default function App() {
  const initialAutostart = useMemo(() => shouldAutostart(), []);
  const initialWorldName = useMemo(() => getInitialWorldParam(), []);

  const [phase, setPhase] = useState<GamePhase>(initialAutostart ? 'playing' : 'title');
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [inventoryInitialTab, setInventoryInitialTab] = useState<InventoryTabKey>('backpack');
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

  // Player inventory, vault storage, currency & avatar cosmetics
  const [backpack, setBackpack] = useState<InventorySlot[]>(() => createStarterBackpack());
  const [vault, setVault] = useState<StorageSlot[]>(() => createStarterVaultStorage());
  const [gems, setGems] = useState<number>(350);
  const [xp, setXp] = useState<number>(0);
  const [level, setLevel] = useState<number>(1);
  const [avatarColor, setAvatarColor] = useState<string>('#2563EB');
  const [avatarAccessory, setAvatarAccessory] = useState<AvatarAccessory>('none');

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
    scope: 'sb' | 'mod' | 'server';
    sender: string;
    text: string;
  } | null>(null);
  const broadcastTimerRef = useRef<number | null>(null);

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
  });

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome-1',
      sender: 'System',
      text: 'GrowVault V2.01 siap! 232 blok & seed · Tarik ▲ Tas [I] · Tanam & splice 2 seed · Wrench [E] edit Lock/Door · /help.',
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

  backpackRef.current = backpack;
  gemsRef.current = gems;
  xpRef.current = xp;
  levelRef.current = level;
  avatarColorRef.current = avatarColor;
  playerNameRef.current = playerName;
  actorIdRef.current = actorId;
  effectiveRoleRef.current = effectiveRole;
  firebaseUserRef.current = firebaseUser;
  vaultTokenRef.current = vaultToken;

  const pushChat = useCallback(
    (
      text: string,
      kind: ChatMessage['kind'] = 'system',
      sender: string = 'System',
      role?: Role
    ) => {
      setChatMessages((prev) => {
        const next: ChatMessage[] = [
          ...prev,
          {
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            sender,
            role,
            text,
            kind,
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
        chatOpen
    );
  }, [activeModal, editingSign, editingLock, editingDoor, chatOpen]);

  // Keep engine player identity synced
  useEffect(() => {
    engineRef.current?.setPlayerIdentity(actorId, playerName, effectiveRole, avatarColor);
  }, [actorId, playerName, effectiveRole, avatarColor]);

  // Keep engine V2 avatar accessory synced
  useEffect(() => {
    engineRef.current?.setAvatarAccessory(avatarAccessory);
  }, [avatarAccessory]);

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
        setGems((prev) => prev + amount);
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
          pushChat(`🎲 ${playerNameRef.current} melempar Dice Block → ${roll}!`, 'system');
          soundEngine.play('gem');
          return;
        }
        if (fgId === 151) {
          const spin = Math.floor(Math.random() * 37);
          pushChat(`🎡 ${playerNameRef.current} memutar Roulette Wheel → ${spin}!`, 'system');
          soundEngine.play('gem');
          return;
        }
        if (fgId === 152) {
          const notes = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
          pushChat(`♪ Piano Note Block memainkan nada ${notes[(tx + ty) % notes.length]}!`, 'system');
          soundEngine.play('gem');
          return;
        }
        if (fgId === 154 && w) {
          pushChat(`💓 Heart Monitor: Pemilik ${w.ownerName} · Status: ONLINE · World ${w.name}.`, 'success');
          soundEngine.play('command');
          return;
        }
        if (isSeedId(fgId) && eng) {
          const info = eng.getTreeInfo(tx, ty);
          const parent = getBlock(info.blockId);
          const pct = Math.round(info.progress * 100);
          const badge = info.spliced ? ' [SPLICED]' : '';
          const status =
            info.stage === 'mature'
              ? `MATANG (${info.fruitCount} buah siap panen!)`
              : `${info.stage === 'sprout' ? 'Tunas' : 'Benih'} ${pct}% · sisa ${info.remainingText}`;
          pushChat(
            `${parent?.name ?? 'Growtopia'} Tree${badge} (${tx},${ty}) · ${status}`,
            'system'
          );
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
    if (activeModal === 'worlds' && firebaseUser) {
      void handleRefreshCloudWorlds();
    }
  }, [activeModal, firebaseUser, handleRefreshCloudWorlds]);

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

  const handleVisitWorld = useCallback(
    async (rawName: string, targetDoorId?: string) => {
      const clean = sanitizeWorldName(rawName);
      if (!clean) return;
      const engine = engineRef.current;
      if (!engine) return;

      // Save current world into local cache first
      const prev = engine.getWorld();
      localWorldCacheRef.current.set(prev.name, prev);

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
    [actorId, playerName, pushChat, schedulePlayerCloudSave]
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
        setInventoryInitialTab('backpack');
        setActiveModal('inventory');
      } else {
        setActiveModal(modal);
      }
    },
    []
  );

  const handleTouchChange = useCallback(
    (patch: { left?: boolean; right?: boolean; jump?: boolean; down?: boolean; action?: boolean }) => {
      engineRef.current?.setTouchInput(patch);
    },
    []
  );

  const showBroadcastBanner = useCallback(
    (scope: 'sb' | 'mod' | 'server', sender: string, text: string) => {
      setBroadcastBanner({ scope, sender, text });
      if (broadcastTimerRef.current !== null) {
        window.clearTimeout(broadcastTimerRef.current);
      }
      broadcastTimerRef.current = window.setTimeout(() => {
        setBroadcastBanner(null);
        broadcastTimerRef.current = null;
      }, 5500);
    },
    []
  );

  const handleDropItem = useCallback(
    (blockId: number, amount: number) => {
      const def = getBlock(blockId);
      const { slots, removed } = removeFromBackpack(backpackRef.current, blockId, amount);
      if (removed <= 0) {
        pushChat(`Item ${def?.name ?? `#${blockId}`} tidak ada di backpack.`, 'warning');
        return;
      }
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
      setBackpack(slots);
      if (selectedBlockId === blockId && getItemCount(slots, blockId) === 0) {
        setToolMode('fist');
        setSelectedBlockId(null);
      }
      soundEngine.play('break');
      pushChat(`Dibuang: ${removed}x ${def?.name ?? blockId}.`, 'system');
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
        pushChat(text, 'chat', playerName, effectiveRole);
        engineRef.current?.showSpeechBubble(text);
        soundEngine.play('place');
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
      gems,
      handleConvertLock,
      handleDropItem,
      handleExportBackup,
      handleManualSave,
      handleOpenUiModal,
      handleRevokeAllSessions,
      handleTrashItem,
      handleVisitWorld,
      hud.worldName,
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

      // Title screen: Enter or Space starts immediately unless auth modal is open
      if (phase === 'title') {
        if (!activeModal && !inInput && (e.code === 'Enter' || e.code === 'Space')) {
          e.preventDefault();
          handleStartGame();
        } else if (activeModal && e.code === 'Escape') {
          e.preventDefault();
          setActiveModal(null);
        }
        return;
      }

      if (e.code === 'Escape') {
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
  }, [phase, activeModal, editingSign, editingLock, editingDoor, inventoryDrawerOpen, chatOpen, handleStartGame]);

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

      {/* Title Screen Overlay over live panning START world */}
      {phase === 'title' && (
        <TitleOverlay
          onStart={handleStartGame}
          onOpenAuth={() => setActiveModal('security')}
          signedInName={vaultAccount?.displayName ?? cloudDisplayName}
          signedInRole={effectiveRole}
          ownerClaimed={authStatus?.ownerClaimed ?? false}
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
        />
      )}

      {/* Focused Pause Modal */}
      {phase === 'paused' && (
        <PauseModal
          hud={hud}
          gems={gems}
          isCloudSynced={Boolean(firebaseUser)}
          onResume={() => setPhase('playing')}
          onSaveCloud={() => void handleManualSave()}
          onRespawn={() => {
            engineRef.current?.respawnPlayer();
            setPhase('playing');
          }}
          onReturnTitle={() => {
            setActiveModal(null);
            setInventoryDrawerOpen(false);
            setEditingSign(null);
            setEditingLock(null);
            setEditingDoor(null);
            setChatOpen(false);
            setPhase('title');
          }}
        />
      )}

      {/* Inventory, Vault Storage, Splice, Gem Store & Avatar Modal */}
      {activeModal === 'inventory' && (
        <InventoryModal
          backpack={backpack}
          vault={vault}
          gems={gems}
          selectedBlockId={selectedBlockId}
          initialTab={inventoryInitialTab}
          avatarColor={avatarColor}
          avatarAccessory={avatarAccessory}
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

      {/* World Browser, Live Minimap, RLE Backup & Firebase Sync */}
      {activeModal === 'worlds' && (
        <WorldBrowserModal
          hud={hud}
          isCloudSynced={Boolean(firebaseUser)}
          cloudWorlds={cloudWorlds}
          loadingCloud={loadingCloudWorlds}
          onRenderMinimap={handleRenderMinimap}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          onClose={() => setActiveModal(null)}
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

      {/* Dual Auth (Encrypted scrypt Vault + Firebase Google), Brute Force, Rate Limit, Roles & Termux */}
      {activeModal === 'security' && (
        <AuthSecurityModal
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
    </main>
  );
}
