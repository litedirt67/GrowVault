import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Backpack,
  ChevronDown,
  ChevronUp,
  DoorOpen,
  FolderTree,
  Gamepad2,
  Globe,
  Hammer,
  Lock,
  Map as MapIcon,
  MessageSquare,
  Pause,
  Search,
  Send,
  Shield,
  ShoppingBag,
  Sparkles,
  Trash2,
  Unlock,
  User,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { getBlock, isSeedId } from '../assets/blocks/index';
import { COMMAND_LIST, EMOTE_CATALOG } from '../game/commands';
import { MAX_BACKPACK_SLOTS } from '../game/inventory';
import { ROLE_META } from '../game/roles';
import type { ChatMessage, HudSnapshot, InventorySlot, Role, ToolMode } from '../game/types';
import { BlockIcon } from './BlockIcon';

type DrawerFilter = 'all' | 'blocks' | 'seeds' | 'locks';

interface HudOverlayProps {
  hud: HudSnapshot;
  playerName: string;
  role: Role;
  gems: number;
  isCloudSynced: boolean;
  isVaultSignedIn: boolean;
  muted: boolean;
  toolMode: ToolMode;
  selectedBlockId: number | null;
  backpack: InventorySlot[];
  inventoryExpanded: boolean;
  onToggleInventoryExpanded: () => void;
  onDropItem: (blockId: number, amount: number) => void;
  onTrashItem: (blockId: number, amount: number) => void;
  onDepositQuick: (blockId: number, amount: number) => void;
  onEnterNearbyDoor: () => void;
  chatMessages: ChatMessage[];
  chatOpen: boolean;
  chatPrefill?: string;
  onConsumeChatPrefill?: () => void;
  onSetChatOpen: (open: boolean) => void;
  onSubmitChat: (text: string) => void;
  onSelectTool: (mode: ToolMode, blockId: number | null) => void;
  onOpenModal: (
    modal: 'inventory' | 'vault' | 'splice' | 'shop' | 'avatar' | 'assets' | 'worlds' | 'security'
  ) => void;
  onToggleMute: () => void;
  onPause: () => void;
  showMinimap: boolean;
  onToggleMinimap: () => void;
  onRenderMinimap: (canvas: HTMLCanvasElement) => void;
  onTouchChange: (patch: { left?: boolean; right?: boolean; jump?: boolean; down?: boolean; action?: boolean }) => void;
  broadcastBanner?: { scope: 'sb' | 'mod' | 'server'; sender: string; text: string } | null;
}

interface TouchButtonProps {
  label: string;
  testId: string;
  sizeClass: string;
  accent?: 'cyan' | 'orange' | 'green';
  onActiveChange: (active: boolean) => void;
  children: React.ReactNode;
}

/**
 * Multi-touch safe pointer button with ref-stabilized callback (NEVER resets on HUD re-renders!)
 * and window-level pointerup/cancel/blur release so Run + Jump + Punch work simultaneously
 * with zero delay or dropped holds.
 */
function MultiTouchButton({
  label,
  testId,
  sizeClass,
  accent = 'cyan',
  onActiveChange,
  children,
}: TouchButtonProps) {
  const activePointerId = useRef<number | null>(null);
  const cbRef = useRef(onActiveChange);
  cbRef.current = onActiveChange;
  const [pressed, setPressed] = useState(false);

  const forceRelease = useRef(() => {
    if (activePointerId.current === null) return;
    activePointerId.current = null;
    setPressed(false);
    cbRef.current(false);
  });

  useEffect(() => {
    const onWinUp = (e: PointerEvent) => {
      if (activePointerId.current === e.pointerId) {
        forceRelease.current();
      }
    };
    const onBlur = () => forceRelease.current();
    window.addEventListener('pointerup', onWinUp, true);
    window.addEventListener('pointercancel', onWinUp, true);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('pointerup', onWinUp, true);
      window.removeEventListener('pointercancel', onWinUp, true);
      window.removeEventListener('blur', onBlur);
      forceRelease.current();
    };
  }, []);

  const release = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    forceRelease.current();
  };

  const accentClass =
    accent === 'orange'
      ? 'gt-btn-orange text-[#261200]'
      : accent === 'green'
      ? 'gt-btn-green text-white'
      : 'gt-touch-btn';

  return (
    <button
      type="button"
      tabIndex={-1}
      data-testid={testId}
      data-active={pressed ? 'true' : 'false'}
      aria-label={label}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (activePointerId.current !== null && activePointerId.current !== e.pointerId) return;
        activePointerId.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore in synthetic environments
        }
        setPressed(true);
        cbRef.current(true);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      className={`${accentClass} ${sizeClass} rounded-xl flex items-center justify-center cursor-pointer select-none touch-none ${
        pressed ? 'scale-95 brightness-110' : ''
      }`}
      style={{ WebkitTapHighlightColor: 'transparent', WebkitUserSelect: 'none' }}
    >
      {children}
    </button>
  );
}

interface GrowtopiaWalkPadProps {
  sizeClass: string;
  onDirectionChange: (dir: -1 | 0 | 1) => void;
}

/**
 * Growtopia-authentic continuous Left/Right touch D-Pad:
 * - Press & hold Left or Right reliably across HUD re-renders (never drops input!).
 * - Slide your thumb seamlessly between ◀ and ▶ without lifting your finger!
 * - Also supports two-finger quick direction override.
 */
function GrowtopiaWalkPad({ sizeClass, onDirectionChange }: GrowtopiaWalkPadProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef<Map<number, -1 | 1>>(new Map());
  const lastDirRef = useRef<-1 | 0 | 1>(0);
  const cbRef = useRef(onDirectionChange);
  cbRef.current = onDirectionChange;
  const [dirState, setDirState] = useState<-1 | 0 | 1>(0);

  const commitDir = (next: -1 | 0 | 1) => {
    if (lastDirRef.current === next) return;
    lastDirRef.current = next;
    setDirState(next);
    cbRef.current(next);
  };

  const resolveDirFromX = (clientX: number, fallback: -1 | 1): -1 | 1 => {
    const el = containerRef.current;
    if (!el) return fallback;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return fallback;
    return clientX < rect.left + rect.width * 0.5 ? -1 : 1;
  };

  const recomputeFromMap = () => {
    if (pointersRef.current.size === 0) {
      commitDir(0);
      return;
    }
    // Use the most recently active pointer direction (snappy Growtopia turnaround)
    let latest: -1 | 1 = 1;
    for (const val of pointersRef.current.values()) {
      latest = val;
    }
    commitDir(latest);
  };

  useEffect(() => {
    const onWinUp = (e: PointerEvent) => {
      if (pointersRef.current.delete(e.pointerId)) {
        recomputeFromMap();
      }
    };
    const onBlur = () => {
      if (pointersRef.current.size > 0 || lastDirRef.current !== 0) {
        pointersRef.current.clear();
        commitDir(0);
      }
    };
    window.addEventListener('pointerup', onWinUp, true);
    window.addEventListener('pointercancel', onWinUp, true);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('pointerup', onWinUp, true);
      window.removeEventListener('pointercancel', onWinUp, true);
      window.removeEventListener('blur', onBlur);
      pointersRef.current.clear();
      if (lastDirRef.current !== 0) {
        lastDirRef.current = 0;
        cbRef.current(0);
      }
    };
  }, []);

  const handlePadDown = (e: React.PointerEvent<HTMLDivElement>, hint?: -1 | 1) => {
    e.preventDefault();
    e.stopPropagation();
    const d = hint ?? resolveDirFromX(e.clientX, -1);
    pointersRef.current.set(e.pointerId, d);
    try {
      containerRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore in synthetic environments
    }
    commitDir(d);
  };

  const handlePadMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    e.preventDefault();
    e.stopPropagation();
    const prev = pointersRef.current.get(e.pointerId) ?? -1;
    const next = resolveDirFromX(e.clientX, prev);
    if (next !== prev) {
      pointersRef.current.set(e.pointerId, next);
      recomputeFromMap();
    }
  };

  const handlePadUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    e.stopPropagation();
    pointersRef.current.delete(e.pointerId);
    recomputeFromMap();
  };

  return (
    <div
      ref={containerRef}
      data-testid="touch-left-cluster"
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      onPointerDown={(e) => handlePadDown(e)}
      onPointerMove={handlePadMove}
      onPointerUp={handlePadUp}
      onPointerCancel={handlePadUp}
      className="fixed bottom-2.5 left-2.5 z-10 pointer-events-auto flex items-center gap-2 touch-none select-none"
      style={{ WebkitTapHighlightColor: 'transparent', WebkitUserSelect: 'none' }}
    >
      <button
        type="button"
        tabIndex={-1}
        data-testid="touch-left"
        data-active={dirState === -1 ? 'true' : 'false'}
        aria-label="Gerak Kiri"
        onPointerDown={(e) => handlePadDown(e as unknown as React.PointerEvent<HTMLDivElement>, -1)}
        className={`gt-touch-btn ${sizeClass} rounded-xl flex items-center justify-center cursor-pointer select-none touch-none ${
          dirState === -1 ? 'scale-95 brightness-125' : ''
        }`}
      >
        <ArrowLeft className="w-6 h-6 pointer-events-none" />
      </button>
      <button
        type="button"
        tabIndex={-1}
        data-testid="touch-right"
        data-active={dirState === 1 ? 'true' : 'false'}
        aria-label="Gerak Kanan"
        onPointerDown={(e) => handlePadDown(e as unknown as React.PointerEvent<HTMLDivElement>, 1)}
        className={`gt-touch-btn ${sizeClass} rounded-xl flex items-center justify-center cursor-pointer select-none touch-none ${
          dirState === 1 ? 'scale-95 brightness-125' : ''
        }`}
      >
        <ArrowRight className="w-6 h-6 pointer-events-none" />
      </button>
    </div>
  );
}

function readViewportMetrics() {
  if (typeof window === 'undefined') {
    return { w: 1280, h: 720, coarse: false };
  }
  const coarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return { w: window.innerWidth, h: window.innerHeight, coarse };
}

export function HudOverlay({
  hud,
  playerName,
  role,
  gems,
  isCloudSynced,
  isVaultSignedIn,
  muted,
  toolMode,
  selectedBlockId,
  backpack,
  inventoryExpanded,
  onToggleInventoryExpanded,
  onDropItem,
  onTrashItem,
  onDepositQuick,
  onEnterNearbyDoor,
  chatMessages,
  chatOpen,
  chatPrefill,
  onConsumeChatPrefill,
  onSetChatOpen,
  onSubmitChat,
  onSelectTool,
  onOpenModal,
  onToggleMute,
  onPause,
  showMinimap,
  onToggleMinimap,
  onRenderMinimap,
  onTouchChange,
  broadcastBanner,
}: HudOverlayProps) {
  const [draft, setDraft] = useState('');
  const [drawerFilter, setDrawerFilter] = useState<DrawerFilter>('all');
  const [drawerQuery, setDrawerQuery] = useState('');
  const [vp, setVp] = useState(readViewportMetrics);
  const [manualTouch, setManualTouch] = useState<boolean | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const onResize = () => setVp(readViewportMetrics());
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  const isPortrait = vp.w < vp.h;
  const isShortLandscape = vp.w > vp.h && vp.h <= 500;
  const autoTouch = vp.coarse || vp.w <= 1024 || isShortLandscape;
  const showTouchControls = manualTouch !== null ? manualTouch : autoTouch;

  const touchCbRef = useRef(onTouchChange);
  touchCbRef.current = onTouchChange;

  // Release any held touch buttons ONLY when touch overlay actually hides or drawer opens
  useEffect(() => {
    if (!showTouchControls || inventoryExpanded) {
      touchCbRef.current({ left: false, right: false, jump: false, down: false, action: false });
    }
  }, [showTouchControls, inventoryExpanded]);

  useEffect(() => {
    if (!showMinimap || !minimapRef.current) return;
    onRenderMinimap(minimapRef.current);
  }, [showMinimap, hud.worldName, hud.tileX, hud.tileY, hud.rleRuns, hud.worldTheme, onRenderMinimap]);

  useEffect(() => {
    if (chatOpen && chatPrefill) {
      setDraft(chatPrefill);
      onConsumeChatPrefill?.();
      requestAnimationFrame(() => {
        const el = inputRef.current;
        if (el) {
          el.focus();
          el.setSelectionRange(chatPrefill.length, chatPrefill.length);
        }
      });
    }
  }, [chatOpen, chatPrefill, onConsumeChatPrefill]);

  const roleMeta = ROLE_META[role];
  const selectedDef = selectedBlockId ? getBlock(selectedBlockId) : null;
  const selectedSlot = selectedBlockId
    ? backpack.find((s) => s.blockId === selectedBlockId) ?? null
    : null;

  const filteredBackpack = useMemo(() => {
    const q = drawerQuery.trim().toLowerCase();
    return backpack.filter((slot) => {
      const def = getBlock(slot.blockId);
      if (!def) return false;
      if (drawerFilter === 'seeds' && !isSeedId(slot.blockId) && slot.blockId !== 32) return false;
      if (drawerFilter === 'locks' && !def.isLock) return false;
      if (drawerFilter === 'blocks' && isSeedId(slot.blockId)) return false;
      if (q && !def.name.toLowerCase().includes(q) && !def.code.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [backpack, drawerFilter, drawerQuery]);

  // Number of quick visible slots in collapsed Growtopia bottom bar tailored to screen width
  const collapsedSlotCount = isPortrait && vp.w < 430 ? 5 : isShortLandscape ? 6 : 8;
  const hotbarSlots = backpack.slice(0, collapsedSlotCount);

  const suggestions =
    chatOpen && draft.startsWith('/')
      ? COMMAND_LIST.filter(
          (c) =>
            ROLE_META[c.minRole].rank <= roleMeta.rank &&
            c.usage.toLowerCase().includes(draft.toLowerCase().split(' ')[0])
        ).slice(0, 5)
      : [];

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) {
      onSetChatOpen(false);
      return;
    }
    onSubmitChat(trimmed);
    setDraft('');
    onSetChatOpen(false);
  };

  const recentMessages = chatOpen
    ? chatMessages.slice(-7)
    : isShortLandscape
    ? chatMessages.slice(-1)
    : chatMessages.slice(-2);

  const hasEnterableDoor = Boolean(
    hud.nearbyDoor && (hud.nearbyDoor.destination || hud.nearbyDoor.isMainDoor)
  );

  // Clean zero-overlap sizing for Touch Controls across Portrait & Landscape
  const touchSize = isShortLandscape ? 'w-12 h-12' : isPortrait ? 'w-13 h-13' : 'w-14 h-14';
  const utilBtnSize = isShortLandscape || isPortrait ? 'w-9 h-9' : 'w-10 h-10';
  const slotSize =
    isShortLandscape
      ? 'w-10 h-10'
      : isPortrait && vp.w < 410
      ? 'w-10 h-10'
      : 'w-11 h-11 sm:w-12 sm:h-12';

  // In portrait with touch controls, stack the bottom inventory dock ABOVE the thumb row so ZERO overlap!
  const dockBottomClass = showTouchControls && isPortrait ? 'bottom-[74px]' : 'bottom-1.5 sm:bottom-2.5';
  const dockWidthClass =
    showTouchControls && !isPortrait
      ? 'max-w-[calc(100vw-276px)]'
      : 'max-w-[calc(100vw-16px)]';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* ==================== TOP PERIMETER HUD ==================== */}
      <div
        data-testid="hud-top"
        className={`fixed top-0 left-0 right-0 flex items-start justify-between gap-2 ${
          isShortLandscape ? 'p-1.5 px-2.5' : 'p-2 sm:p-3.5'
        }`}
      >
        {/* Top-Left World & Gem Plaque */}
        <div className="pointer-events-auto flex flex-col gap-1 min-w-0 max-w-[56vw] sm:max-w-none">
          <div
            className={`gt-drawer rounded-lg flex items-center gap-2 sm:gap-3 ${
              isShortLandscape || isPortrait ? 'px-2 py-1' : 'px-3 py-1.5'
            }`}
          >
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenModal('worlds');
              }}
              className="text-left group cursor-pointer min-w-0 focus-visible:outline-2 focus-visible:outline-[#F5B82E]"
              aria-label={`Pindah world, saat ini ${hud.worldName}`}
            >
              <div className="flex items-center gap-1">
                {hud.isLocked ? (
                  <Lock className="w-3.5 h-3.5 text-[#FEF08A] shrink-0" aria-hidden="true" />
                ) : (
                  <Unlock className="w-3.5 h-3.5 text-[#7CE2F7] shrink-0" aria-hidden="true" />
                )}
                <span className="font-display font-extrabold text-xs sm:text-base tracking-wide text-[#FFF7E1] group-hover:text-[#FEF08A] truncate max-w-[82px] sm:max-w-[170px] gv-text-stroke">
                  {hud.worldName}
                </span>
              </div>
              {!isShortLandscape && (
                <div className="text-[10px] sm:text-[11px] text-[#CFF4FF] leading-tight whitespace-nowrap truncate max-w-[116px] sm:max-w-none">
                  <span style={{ color: roleMeta.nameColor }} className="font-bold">
                    {playerName}
                  </span>
                  <span className="hidden sm:inline">
                    <span className="mx-1 opacity-70" aria-hidden="true">·</span>
                    <span style={{ color: roleMeta.color }} className="font-semibold">
                      {roleMeta.label}
                    </span>
                    <span className="mx-1 opacity-70" aria-hidden="true">·</span>
                    <span className="font-mono-num">
                      {hud.tileX},{hud.tileY}
                    </span>
                  </span>
                </div>
              )}
            </button>

            <div className="h-6 w-px bg-[#071924]" aria-hidden="true" />

            {/* Prominent Gem Counter (clickable -> Toko Gem) */}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenModal('shop');
              }}
              className="flex items-center gap-1 shrink-0 cursor-pointer group focus-visible:outline-2 focus-visible:outline-[#10B981]"
              title="Buka Toko Gem (/shop)"
              aria-label={`Saldo ${gems} gems, klik untuk buka Toko Gem`}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" aria-hidden="true">
                <polygon points="12,2 21,12 12,22 3,12" fill="#071924" />
                <polygon points="12,4.5 18.5,12 12,19.5 5.5,12" fill="#10B981" />
                <polygon points="12,4.5 15.2,12 12,15.5 8.8,12" fill="#6EE7B7" />
                <rect x="9" y="8" width="2.5" height="2.5" fill="#FFFFFF" />
              </svg>
              <div className="leading-none text-left">
                <div className="font-mono-num font-bold text-xs sm:text-sm text-[#A7F3D0] group-hover:text-white gv-text-stroke">
                  {Math.round(gems).toLocaleString('id-ID')}
                </div>
                {!isShortLandscape && (
                  <div className="hidden sm:block text-[8.5px] font-bold tracking-wider text-[#B3DFEE] uppercase">
                    Gems
                  </div>
                )}
              </div>
            </button>
          </div>

          {!isPortrait && !isShortLandscape && (
            <div className="hidden md:flex items-center gap-2 px-1 text-[11px] font-medium text-[#F1F5F9] gv-text-stroke">
              <span>{hud.isLocked ? `Terkunci: ${hud.ownerName}` : 'World Terbuka'}</span>
              <span aria-hidden="true">·</span>
              <span>{isCloudSynced ? 'Firebase Sync' : 'Mode Lokal'}</span>
              <span aria-hidden="true">·</span>
              <span>{isVaultSignedIn ? 'GrowID Aman' : 'Guest'}</span>
            </div>
          )}
        </div>

        {/* Top-Right Compact Utility Icon Cluster + Optional Minimap */}
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenModal('assets');
              }}
              className={`gt-btn-cyan ${utilBtnSize} rounded-lg flex items-center justify-center cursor-pointer`}
              title="Katalog 288 Blok & Seed (B)"
              aria-label="Buka Folder Aset Blok"
            >
              <FolderTree className="w-4 h-4 text-[#A7F3D0]" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenModal('worlds');
              }}
              className={`gt-btn-cyan ${utilBtnSize} rounded-lg flex items-center justify-center cursor-pointer`}
              title="Daftar, Backup & Pindah World (G)"
              aria-label="Buka Daftar World"
            >
              <Globe className="w-4 h-4 text-white" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenModal('security');
              }}
              className={`gt-btn-cyan ${utilBtnSize} rounded-lg flex items-center justify-center cursor-pointer`}
              title="Log On GrowID & Keamanan (K)"
              aria-label="Buka Login dan Keamanan"
            >
              <Shield className="w-4 h-4 text-[#FEF08A]" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setManualTouch((cur) => (cur === null ? !autoTouch : !cur));
              }}
              className={`${utilBtnSize} rounded-lg flex items-center justify-center cursor-pointer ${
                showTouchControls ? 'gt-btn-orange' : 'gt-btn-cyan'
              }`}
              title={showTouchControls ? 'Sembunyikan Tombol Sentuh' : 'Tampilkan Tombol Sentuh'}
              aria-label="Toggle tombol kontrol sentuh"
            >
              <Gamepad2 className="w-4 h-4" />
            </button>

            {!isPortrait && !isShortLandscape && (
              <>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleMinimap();
                  }}
                  className={`${utilBtnSize} rounded-lg hidden sm:flex items-center justify-center cursor-pointer ${
                    showMinimap ? 'gt-btn-orange' : 'gt-btn-cyan'
                  }`}
                  title={showMinimap ? 'Sembunyikan Minimap (N)' : 'Tampilkan Minimap (N)'}
                  aria-label={showMinimap ? 'Sembunyikan Minimap' : 'Tampilkan Minimap'}
                >
                  <MapIcon className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleMute();
                  }}
                  className={`gt-btn-cyan ${utilBtnSize} rounded-lg hidden sm:flex items-center justify-center cursor-pointer`}
                  title={muted ? 'Aktifkan Suara (M)' : 'Bisukan Suara (M)'}
                  aria-label={muted ? 'Aktifkan Suara' : 'Bisukan Suara'}
                >
                  {muted ? (
                    <VolumeX className="w-4 h-4 text-[#FECACA]" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className={`gt-btn-cyan ${utilBtnSize} rounded-lg flex items-center justify-center cursor-pointer`}
              title="Jeda (Esc / P)"
              aria-label="Jeda Game"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {showMinimap && !isPortrait && !isShortLandscape && (
            <div className="pointer-events-auto gt-drawer rounded-lg p-1.5 hidden sm:flex flex-col gap-1">
              <canvas
                ref={minimapRef}
                width={160}
                height={90}
                aria-label={`Minimap world ${hud.worldName}`}
                className="w-40 h-[90px] rounded border border-[#071924]"
                style={{ imageRendering: 'pixelated' }}
              />
              <div className="flex items-center justify-between px-0.5 text-[10px] font-mono-num text-[#CFF4FF]">
                <span>{hud.worldName}</span>
                <span>
                  {hud.tileX},{hud.tileY}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ==================== SUPER-BROADCAST / MOD BANNER ==================== */}
      {broadcastBanner && (
        <div
          data-testid="broadcast-banner"
          className="fixed top-[58px] sm:top-[68px] left-1/2 -translate-x-1/2 z-20 pointer-events-none max-w-[92vw] sm:max-w-xl px-2"
        >
          <div
            className={`px-3.5 py-1.5 rounded-lg border-2 border-[#071924] text-xs font-bold text-center gv-text-stroke shadow-[0_4px_0_rgba(7,25,36,0.65)] ${
              broadcastBanner.scope === 'server'
                ? 'bg-[#B45309] text-[#FEF08A]'
                : broadcastBanner.scope === 'mod'
                ? 'bg-[#0369A1] text-[#E0F2FE]'
                : 'bg-[#155E75] text-[#CFFAFE]'
            }`}
          >
            <span className="uppercase tracking-wider mr-1.5 opacity-90">
              {broadcastBanner.scope === 'server'
                ? '[OWNER]'
                : broadcastBanner.scope === 'mod'
                ? '[MOD]'
                : '[SB]'}
            </span>
            <span className="text-white mr-1">{broadcastBanner.sender}:</span>
            <span>{broadcastBanner.text}</span>
          </div>
        </div>
      )}

      {/* Active Moderator / Status Flags compact text readout (only visible when active) */}
      {hud.modFlags &&
        (hud.modFlags.fly ||
          hud.modFlags.ghost ||
          hud.modFlags.invis ||
          hud.modFlags.frozen ||
          hud.modFlags.muted ||
          hud.modFlags.cursed ||
          hud.modFlags.speedMult !== 1) && (
          <div className="fixed top-[50px] sm:top-[72px] left-2.5 sm:left-3.5 z-10 pointer-events-none text-[10px] font-mono-num font-bold text-[#FEF08A] gv-text-stroke">
            {[
              hud.modFlags.fly ? 'FLY' : null,
              hud.modFlags.ghost ? 'GHOST' : null,
              hud.modFlags.invis ? 'INVIS' : null,
              hud.modFlags.speedMult !== 1 ? `SPEED ${hud.modFlags.speedMult}x` : null,
              hud.modFlags.frozen ? 'FROZEN' : null,
              hud.modFlags.muted ? 'DUCT-TAPE' : null,
              hud.modFlags.cursed ? 'CURSED' : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            {(hud.modFlags.fly || hud.modFlags.ghost) && !showTouchControls && (
              <span className="ml-2 text-[#BAE6FD] font-semibold">(W/↑ naik · S/↓/Shift turun)</span>
            )}
          </div>
        )}

      {/* ==================== CHAT / SLASH COMMAND CLUSTER ==================== */}
      {!inventoryExpanded && (
        <div
          className={`fixed left-2 sm:left-3.5 z-10 flex flex-col gap-1 ${
            showTouchControls && isPortrait
              ? 'bottom-[152px] max-w-[calc(100vw-16px)]'
              : showTouchControls && isShortLandscape
              ? 'top-[52px] max-w-[260px]'
              : 'bottom-2.5 sm:bottom-3.5 max-w-[290px] xl:max-w-[330px]'
          }`}
        >
          {recentMessages.length > 0 && (chatOpen || !isShortLandscape) && (
            <div
              className={`rounded-md px-2.5 py-1 text-[11px] space-y-0.5 ${
                chatOpen
                  ? 'gt-drawer pointer-events-auto max-h-36 overflow-y-auto gv-scroll'
                  : 'bg-[rgba(7,25,37,0.58)] pointer-events-none'
              }`}
            >
              {recentMessages.map((msg) => (
                <div key={msg.id} className="leading-snug break-words">
                  {msg.kind === 'chat' && (
                    <>
                      <span
                        className="font-bold mr-1"
                        style={{ color: msg.role ? ROLE_META[msg.role].nameColor : '#F3EAD8' }}
                      >
                        {msg.role && msg.role !== 'player' ? `[${ROLE_META[msg.role].shortLabel}] ` : ''}
                        {msg.sender}:
                      </span>
                      <span className="text-[#F8FAFC]">{msg.text}</span>
                    </>
                  )}
                  {msg.kind === 'command' && (
                    <span className="font-mono-num text-[#7CE2F7]">{msg.text}</span>
                  )}
                  {msg.kind === 'success' && (
                    <span className="text-[#6EE7B7] font-medium">{msg.text}</span>
                  )}
                  {msg.kind === 'warning' && (
                    <span className="text-[#FEF08A] font-medium">{msg.text}</span>
                  )}
                  {msg.kind === 'error' && (
                    <span className="text-[#FCA5A5] font-medium">{msg.text}</span>
                  )}
                  {msg.kind === 'system' && (
                    <span className="text-[#D9F4FF]">{msg.text}</span>
                  )}
                </div>
              ))}
            </div>
          )}

          {chatOpen ? (
            <div className="pointer-events-auto relative">
              {suggestions.length > 0 && (
                <div className="absolute bottom-full mb-1 left-0 right-0 gt-drawer rounded-md p-1 space-y-0.5 text-[11px]">
                  {suggestions.map((s) => (
                    <button
                      key={s.usage}
                      type="button"
                      onClick={() => {
                        const base = s.usage.split(' ')[0].replace('|', '');
                        setDraft(`${base} `);
                        inputRef.current?.focus();
                      }}
                      className="w-full text-left px-2 py-1 rounded hover:bg-[#236C8C] flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="font-mono-num text-[#FEF08A] font-semibold whitespace-nowrap">
                        {s.usage}
                      </span>
                      <span className="text-[#CFF4FF] truncate">{s.description}</span>
                    </button>
                  ))}
                </div>
              )}
              {suggestions.length === 0 && (
                <div
                  data-testid="quick-emote-bar"
                  className="mb-1 gt-drawer rounded-md px-1.5 py-1 flex items-center gap-1 overflow-x-auto max-w-[310px] sm:max-w-[360px]"
                >
                  {EMOTE_CATALOG.slice(0, 12).map((em) => (
                    <button
                      key={em.id}
                      type="button"
                      onClick={() => {
                        onSubmitChat(`/${em.cmd}`);
                        onSetChatOpen(false);
                      }}
                      title={`/${em.cmd} — ${em.label}`}
                      aria-label={`Emote ${em.label}`}
                      className="gt-slot px-1.5 py-0.5 rounded text-[10px] font-mono-num font-bold whitespace-nowrap cursor-pointer shrink-0 hover:brightness-125"
                      style={{ color: em.color }}
                    >
                      {em.symbol}
                    </button>
                  ))}
                </div>
              )}
              <form onSubmit={handleSend} className="gt-drawer rounded-lg flex items-center p-1 gap-1">
                <input
                  ref={inputRef}
                  type="text"
                  autoFocus
                  value={draft}
                  maxLength={140}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.stopPropagation();
                      onSetChatOpen(false);
                    }
                  }}
                  placeholder="Chat, /dance, /emotes, /help..."
                  aria-label="Input chat dan command"
                  className="gt-input flex-1 text-xs px-2.5 py-1 rounded font-mono-num min-w-0"
                />
                <button
                  type="submit"
                  aria-label="Kirim chat atau command"
                  className="gt-btn-green px-2.5 py-1 rounded text-xs font-bold flex items-center cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          ) : (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onSetChatOpen(true);
              }}
              className="pointer-events-auto self-start gt-btn-cyan px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1.5 cursor-pointer gv-text-stroke"
              aria-label="Buka console chat dan command"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#FEF08A]" />
              <span>{isShortLandscape ? 'Chat' : 'Chat / Cmd'}</span>
              {!isShortLandscape && <span className="font-mono-num text-[#CFF4FF]">[/]</span>}
            </button>
          )}
        </div>
      )}

      {/* ==================== CONTEXTUAL DOOR ENTER BADGE (DESKTOP) ==================== */}
      {!inventoryExpanded && hasEnterableDoor && hud.nearbyDoor && !showTouchControls && (
        <div className="fixed bottom-[94px] left-1/2 -translate-x-1/2 z-10 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onEnterNearbyDoor();
            }}
            className="gt-btn-green px-3.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer gv-text-stroke whitespace-nowrap"
          >
            <DoorOpen className="w-4 h-4" />
            <span>
              Masuk {hud.nearbyDoor.label}
              {hud.nearbyDoor.destination ? ` → ${hud.nearbyDoor.destination}` : ''} [↑]
            </span>
          </button>
        </div>
      )}

      {/* ==================== GROWTOPIA PULL-UP INVENTORY DRAWER ==================== */}
      {inventoryExpanded ? (
        <div
          data-testid="gt-inventory-drawer"
          className="fixed bottom-0 left-0 right-0 z-20 pointer-events-auto flex flex-col items-center px-1.5 sm:px-4"
        >
          {/* Pull-Down Handle */}
          <button
            type="button"
            data-testid="gt-inventory-handle"
            onClick={onToggleInventoryExpanded}
            className="gt-handle px-5 py-1 rounded-t-xl text-xs font-display font-extrabold flex items-center gap-1.5 cursor-pointer gv-text-stroke"
            aria-label="Tutup laci inventory"
          >
            <ChevronDown className="w-4 h-4 text-[#FEF08A]" />
            <span>
              Tas Growtopia ({backpack.length}/{MAX_BACKPACK_SLOTS})
            </span>
          </button>

          {/* Expanded Classic Growtopia Cyan-Blue Drawer */}
          <div
            className={`gt-drawer w-full max-w-4xl rounded-t-xl flex flex-col overflow-hidden ${
              isShortLandscape ? 'h-[76vh]' : isPortrait ? 'h-[58vh]' : 'h-[48vh] max-h-[410px]'
            }`}
          >
            {/* Filter + Search + Quick Modal Links */}
            <div className="px-2.5 sm:px-3.5 py-2 border-b-2 border-[#071924] bg-[rgba(10,38,54,0.72)] flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1 overflow-x-auto">
                {(
                  [
                    ['all', 'Semua'],
                    ['blocks', 'Blok'],
                    ['seeds', 'Seed'],
                    ['locks', 'Lock'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDrawerFilter(key)}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                      drawerFilter === key
                        ? 'gt-btn-orange'
                        : 'gt-slot text-[#CFF4FF] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 flex-wrap">
                <div className="relative">
                  <Search className="w-3 h-3 text-[#7CE2F7] absolute left-2 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={drawerQuery}
                    onChange={(e) => setDrawerQuery(e.target.value)}
                    placeholder="Cari..."
                    aria-label="Cari item di tas"
                    className="gt-input pl-6 pr-2 py-1 rounded text-[11px] w-24 sm:w-32"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onToggleInventoryExpanded();
                    onOpenModal('vault');
                  }}
                  className="gt-btn-cyan px-2 py-1 rounded text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                  title="Buka Vault Storage"
                >
                  <Archive className="w-3 h-3 text-[#FEF08A]" />
                  <span>Vault</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onToggleInventoryExpanded();
                    onOpenModal('splice');
                  }}
                  className="gt-btn-cyan px-2 py-1 rounded text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                  title="Resep Splice"
                >
                  <Sparkles className="w-3 h-3 text-[#6EE7B7]" />
                  <span>Splice</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onToggleInventoryExpanded();
                    onOpenModal('shop');
                  }}
                  className="gt-btn-green px-2 py-1 rounded text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                  title="Toko Gem"
                >
                  <ShoppingBag className="w-3 h-3" />
                  <span>Shop</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onToggleInventoryExpanded();
                    onOpenModal('avatar');
                  }}
                  className="gt-btn-cyan px-2 py-1 rounded text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                  title="Kustomisasi Avatar"
                >
                  <User className="w-3 h-3" />
                  <span className="hidden sm:inline">Avatar</span>
                </button>
              </div>
            </div>

            {/* Square Tile Grid (Fist + Wrench + Backpack Items) */}
            <div className="flex-1 overflow-y-auto gv-scroll p-2.5 sm:p-3">
              <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-10 gap-1.5">
                {/* Fist */}
                <button
                  type="button"
                  onClick={() => onSelectTool('fist', null)}
                  aria-label="Fist"
                  className={`relative aspect-square rounded-lg flex flex-col items-center justify-center cursor-pointer ${
                    toolMode === 'fist' ? 'gt-slot-active' : 'gt-slot'
                  }`}
                >
                  <Hammer className="w-5 h-5 text-[#FEF08A]" />
                  <span className="text-[8.5px] font-bold text-[#FEF08A] mt-0.5">Fist</span>
                </button>

                {/* Wrench */}
                <button
                  type="button"
                  onClick={() => onSelectTool('wrench', null)}
                  aria-label="Wrench"
                  className={`relative aspect-square rounded-lg flex flex-col items-center justify-center cursor-pointer ${
                    toolMode === 'wrench' ? 'gt-slot-active' : 'gt-slot'
                  }`}
                >
                  <Wrench className="w-5 h-5 text-[#7CE2F7]" />
                  <span className="text-[8.5px] font-bold text-[#7CE2F7] mt-0.5">Wrench</span>
                </button>

                {/* Backpack slots */}
                {filteredBackpack.map((slot) => {
                  const def = getBlock(slot.blockId);
                  if (!def) return null;
                  const active = toolMode === 'block' && selectedBlockId === slot.blockId;
                  const seed = isSeedId(slot.blockId);
                  return (
                    <button
                      key={slot.blockId}
                      type="button"
                      onClick={() => onSelectTool('block', slot.blockId)}
                      title={`${def.name} (x${slot.count}) · R${def.rarity}`}
                      aria-label={`${def.name}, jumlah ${slot.count}`}
                      className={`relative aspect-square rounded-lg flex items-center justify-center cursor-pointer ${
                        active ? 'gt-slot-active' : 'gt-slot'
                      }`}
                    >
                      {seed && (
                        <span
                          className="absolute top-1 left-1 w-2 h-2 rounded-full bg-[#34D399] border border-[#071924]"
                          title="Seed"
                        />
                      )}
                      {def.isLock && (
                        <span
                          className="absolute top-1 left-1 w-2 h-2 rounded-full bg-[#F5B82E] border border-[#071924]"
                          title="Lock"
                        />
                      )}
                      <BlockIcon blockId={slot.blockId} size={30} />
                      <span className="absolute bottom-0.5 right-1 font-mono-num font-bold text-[10px] text-[#FEF08A] gv-text-stroke leading-none">
                        {slot.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected-Item Action Footer (classic Growtopia Drop / Vault / Trash bar) */}
            <div className="px-2.5 sm:px-3.5 py-2 border-t-2 border-[#071924] bg-[rgba(9,35,51,0.92)] flex flex-wrap items-center justify-between gap-2 text-xs">
              {selectedDef && selectedSlot ? (
                <>
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 gt-slot rounded flex items-center justify-center shrink-0">
                      <BlockIcon blockId={selectedDef.id} size={22} />
                    </div>
                    <div className="min-w-0 leading-tight">
                      <div className="font-bold text-[#FEF08A] truncate">
                        {selectedDef.name}{' '}
                        <span className="font-mono-num text-white">x{selectedSlot.count}</span>
                      </div>
                      <div className="text-[10px] text-[#BEEBF8] truncate">
                        R{selectedDef.rarity} · {selectedDef.isSeed ? 'Seed (tanam/splice!)' : selectedDef.isDoor ? 'Door 1×1' : selectedDef.isLock ? 'Lock (0 Gem drop)' : selectedDef.folder}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onDropItem(selectedDef.id, 1)}
                      className="gt-btn-orange px-2.5 py-1 rounded text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowDownToLine className="w-3 h-3" />
                      <span>Drop 1</span>
                    </button>
                    {selectedSlot.count >= 5 && (
                      <button
                        type="button"
                        onClick={() => onDropItem(selectedDef.id, Math.min(10, selectedSlot.count))}
                        className="gt-btn-cyan px-2 py-1 rounded text-[11px] font-bold cursor-pointer"
                      >
                        Drop {Math.min(10, selectedSlot.count)}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDepositQuick(selectedDef.id, selectedSlot.count)}
                      className="gt-btn-green px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Archive className="w-3 h-3" />
                      <span>Ke Vault</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onTrashItem(selectedDef.id, 1)}
                      aria-label={`Buang 1 ${selectedDef.name}`}
                      className="px-2 py-1 rounded bg-[#6E2026] hover:bg-[#8B2A32] border-2 border-[#071924] text-[#FECACA] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span className="hidden sm:inline">Trash</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="text-[11px] text-[#CFF4FF] flex items-center justify-between w-full">
                  <span>
                    {toolMode === 'wrench'
                      ? 'Wrench aktif · Klik Lock / Door / Sign / Pohon untuk edit & inspeksi.'
                      : 'Pilih blok atau seed di atas untuk memasang, splice pohon, atau Drop.'}
                  </span>
                  <button
                    type="button"
                    onClick={onToggleInventoryExpanded}
                    className="gt-btn-cyan px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer shrink-0 ml-2"
                  >
                    Pakai
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* ==================== COLLAPSED BOTTOM HOTBAR DOCK ==================== */
        <div
          data-testid="hud-hotbar"
          className={`fixed left-1/2 -translate-x-1/2 z-10 flex flex-col items-center ${dockBottomClass} ${dockWidthClass}`}
        >
          {/* Concise active item readout (hidden on short landscape to save sky space) */}
          {!isShortLandscape && (
            <div className="mb-0.5 text-[10.5px] font-semibold text-[#FFF7E1] gv-text-stroke whitespace-nowrap truncate max-w-full px-1">
              {toolMode === 'fist' && (isPortrait ? 'Fist · Pukul Blok' : 'Fist · Hancurkan blok (Klik / Kanan)')}
              {toolMode === 'wrench' && 'Wrench · Edit Lock / Door / Sign / Pohon'}
              {toolMode === 'block' &&
                selectedDef &&
                `${selectedDef.name} · R${selectedDef.rarity}${
                  selectedDef.isSeed ? ' · Seed' : selectedDef.isLock ? ' · Lock' : ''
                }`}
            </div>
          )}

          {/* Classic Growtopia Pull-Up Tab Handle */}
          <button
            type="button"
            tabIndex={-1}
            data-testid="gt-inventory-handle"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleInventoryExpanded();
            }}
            className="pointer-events-auto gt-handle px-3.5 py-0.5 rounded-t-lg text-[10.5px] font-display font-extrabold flex items-center gap-1 cursor-pointer gv-text-stroke"
            aria-label="Tarik ke atas untuk buka tas inventory"
          >
            <ChevronUp className="w-3.5 h-3.5 text-[#FEF08A]" />
            <Backpack className="w-3 h-3 text-[#FEF08A]" />
            <span>Tas ({backpack.length})</span>
          </button>

          {/* Compact Growtopia Translucent Cyan Tile Dock */}
          <div className="pointer-events-auto gt-drawer rounded-lg p-1 flex items-center gap-1 overflow-x-auto max-w-full">
            {/* Fist tool */}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectTool('fist', null);
              }}
              aria-label="Alat Fist untuk menghancurkan blok"
              className={`relative ${slotSize} rounded flex items-center justify-center cursor-pointer shrink-0 transition-transform ${
                toolMode === 'fist' ? 'gt-slot-active -translate-y-0.5' : 'gt-slot'
              }`}
            >
              <Hammer className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-[#FEF08A]" />
              <span className="hidden sm:block absolute top-0.5 left-1 font-mono-num text-[8.5px] text-[#CFF4FF]">
                F
              </span>
            </button>

            {/* Wrench tool */}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectTool('wrench', null);
              }}
              aria-label="Alat Wrench untuk edit lock, pintu, sign & inspeksi"
              className={`relative ${slotSize} rounded flex items-center justify-center cursor-pointer shrink-0 transition-transform ${
                toolMode === 'wrench' ? 'gt-slot-active -translate-y-0.5' : 'gt-slot'
              }`}
            >
              <Wrench className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-[#7CE2F7]" />
              <span className="hidden sm:block absolute top-0.5 left-1 font-mono-num text-[8.5px] text-[#CFF4FF]">
                E
              </span>
            </button>

            <div className="h-7 w-px bg-[#071924] mx-0.5 shrink-0" aria-hidden="true" />

            {/* Quick square item slots */}
            {Array.from({ length: collapsedSlotCount }, (_, idx) => {
              const slot = hotbarSlots[idx];
              const def = slot ? getBlock(slot.blockId) : undefined;
              const isSelected = toolMode === 'block' && slot && selectedBlockId === slot.blockId;
              const seed = slot ? isSeedId(slot.blockId) : false;

              return (
                <button
                  key={idx}
                  type="button"
                  tabIndex={-1}
                  disabled={!slot}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (slot) onSelectTool('block', slot.blockId);
                  }}
                  aria-label={
                    slot && def
                      ? `Slot ${idx + 1}: ${def.name}, jumlah ${slot.count}`
                      : `Slot ${idx + 1}: kosong`
                  }
                  className={`relative ${slotSize} rounded flex items-center justify-center shrink-0 transition-transform ${
                    !slot
                      ? 'bg-[rgba(7,25,37,0.55)] border-2 border-[#071924] opacity-55 cursor-default'
                      : isSelected
                      ? 'gt-slot-active -translate-y-0.5 cursor-pointer'
                      : 'gt-slot cursor-pointer'
                  }`}
                >
                  {seed ? (
                    <span className="absolute top-0.5 left-0.5 w-2 h-2 rounded-full bg-[#34D399] border border-[#071924]" />
                  ) : (
                    <span className="hidden sm:block absolute top-0.5 left-1 font-mono-num text-[8.5px] text-[#A8DCF0]">
                      {idx + 1}
                    </span>
                  )}
                  {slot && (
                    <>
                      <BlockIcon blockId={slot.blockId} size={isShortLandscape || isPortrait ? 22 : 26} />
                      <span className="absolute bottom-0 right-0.5 font-mono-num font-bold text-[9.5px] text-[#FEF08A] gv-text-stroke leading-none">
                        {slot.count}
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== DESKTOP BOTTOM-RIGHT RLE READOUT ==================== */}
      {!inventoryExpanded && !showTouchControls && (
        <div className="fixed bottom-3 right-3.5 hidden lg:block text-right pointer-events-none">
          <span className="text-[11px] font-mono-num text-[#E2F4FC] gv-text-stroke">
            RLE {hud.rleBytes}B / {hud.rawBytes}B
          </span>
        </div>
      )}

      {/* ==================== MULTI-TOUCH CONTROLS (PORTRAIT & LANDSCAPE) ==================== */}
      {showTouchControls && !inventoryExpanded && (
        <>
          {/* Left Thumb Cluster: Growtopia continuous slide Left/Right Walk D-Pad */}
          <GrowtopiaWalkPad
            sizeClass={touchSize}
            onDirectionChange={(dir) =>
              touchCbRef.current({ left: dir === -1, right: dir === 1 })
            }
          />

          {/* Right Thumb Cluster: Optional Enter Door + Punch/Place + Down (when Fly/Ghost/Water) + Jump */}
          {(() => {
            const showDownBtn = Boolean(hud.modFlags?.fly || hud.modFlags?.ghost || hud.inWater);
            return (
              <div
                data-testid="touch-right-cluster"
                className={`fixed bottom-2.5 right-2.5 z-10 pointer-events-auto flex items-end ${
                  showDownBtn ? 'gap-1.5' : 'gap-2'
                }`}
              >
                {hasEnterableDoor && (
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="touch-door"
                    aria-label="Masuk pintu"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onEnterNearbyDoor();
                    }}
                    className={`gt-btn-cyan ${touchSize} rounded-xl flex items-center justify-center cursor-pointer`}
                  >
                    <DoorOpen className="w-5 h-5 text-[#FEF08A]" />
                  </button>
                )}
                <MultiTouchButton
                  testId="touch-action"
                  label="Pukul atau Pasang Blok"
                  sizeClass={touchSize}
                  accent="orange"
                  onActiveChange={(active) => onTouchChange({ action: active })}
                >
                  <Hammer className="w-5.5 h-5.5" />
                </MultiTouchButton>
                {showDownBtn && isShortLandscape ? (
                  <div className="flex flex-col gap-1.5">
                    <MultiTouchButton
                      testId="touch-jump"
                      label="Naik / Lompat"
                      sizeClass={touchSize}
                      accent="green"
                      onActiveChange={(active) => onTouchChange({ jump: active })}
                    >
                      <ArrowUp className="w-6 h-6" />
                    </MultiTouchButton>
                    <MultiTouchButton
                      testId="touch-down"
                      label="Turun"
                      sizeClass={touchSize}
                      accent="cyan"
                      onActiveChange={(active) => onTouchChange({ down: active })}
                    >
                      <ArrowDown className="w-6 h-6" />
                    </MultiTouchButton>
                  </div>
                ) : (
                  <>
                    {showDownBtn && (
                      <MultiTouchButton
                        testId="touch-down"
                        label="Turun"
                        sizeClass={touchSize}
                        accent="cyan"
                        onActiveChange={(active) => onTouchChange({ down: active })}
                      >
                        <ArrowDown className="w-6 h-6" />
                      </MultiTouchButton>
                    )}
                    <MultiTouchButton
                      testId="touch-jump"
                      label="Lompat"
                      sizeClass={touchSize}
                      accent="green"
                      onActiveChange={(active) => onTouchChange({ jump: active })}
                    >
                      <ArrowUp className="w-6 h-6" />
                    </MultiTouchButton>
                  </>
                )}
              </div>
            );
          })()}
        </>
      )}
    </div>
  );
}
