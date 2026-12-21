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
  Heart,
  Lock,
  Map as MapIcon,
  Menu,
  MessageSquare,
  Radio,
  Search,
  Send,
  Shield,
  ShoppingBag,
  Skull,
  Sparkles,
  Trash2,
  Unlock,
  User,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { getBlock, isSeedId } from '../assets/blocks/index';
import { COMMAND_LIST, EMOTE_CATALOG } from '../game/commands';
import { MAX_BACKPACK_SLOTS } from '../game/inventory';
import { getItemRarityStyle } from '../game/rarity';
import { ROLE_META } from '../game/roles';
import { computeTrashGemRefund } from '../game/shop';
import type {
  ChatMessage,
  FishCatchEvent,
  HudSnapshot,
  InventorySlot,
  Role,
  SupporterTier,
  ToolMode,
} from '../game/types';
import {
  formatWearableStatPills,
  getWearable,
  WEARABLE_CATALOG,
  WEARABLE_SLOT_META,
  type EquippedGear,
} from '../game/wearables';
import { BlockIcon } from './BlockIcon';
import { PixelFishIcon } from './PixelFishIcon';
import { PixelRodIcon } from './PixelRodIcon';
import { WearableIcon } from './WearableIcon';
import type { TouchControlMode } from './PauseModal';

type DrawerFilter = 'all' | 'blocks' | 'seeds' | 'locks' | 'gear';

/**
 * Iconic chunky pixel-art Growtopia Fist icon (replaces generic Hammer on punch/break tool).
 */
function GrowtopiaFistIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className={className}
      style={{ imageRendering: 'pixelated' }}
      aria-hidden="true"
    >
      {/* Crisp dark Growtopia outline */}
      <rect x="3" y="4" width="14" height="12" rx="2" fill="#071B27" />
      <rect x="2" y="7" width="4" height="7" rx="1" fill="#071B27" />
      {/* Warm peach fist palm & knuckles */}
      <rect x="5" y="6" width="10" height="8" fill="#F8C69B" />
      {/* Top sunlit knuckle highlight */}
      <rect x="5" y="6" width="10" height="2" fill="#FFE6CC" />
      {/* Bottom warm shadow */}
      <rect x="5" y="12" width="10" height="2" fill="#D4956A" />
      {/* Individual knuckle ridges */}
      <rect x="7.5" y="6" width="1.1" height="4" fill="#B57449" />
      <rect x="10.2" y="6" width="1.1" height="4" fill="#B57449" />
      <rect x="12.8" y="6" width="1.1" height="4" fill="#B57449" />
      {/* Wrapped front thumb */}
      <rect x="3.5" y="8.5" width="4.5" height="3.5" fill="#F4BC8C" />
      <rect x="3.5" y="8.5" width="4.5" height="1.2" fill="#FFE6CC" />
      <rect x="7" y="9" width="1" height="3" fill="#8C522E" />
    </svg>
  );
}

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
  broadcastBanner?: {
    scope: 'sb' | 'mod' | 'server' | 'legendary' | 'mythic';
    sender: string;
    text: string;
    fishId?: string;
  } | null;
  fishCatchBanner?: FishCatchEvent | null;
  onDismissFishCatch?: () => void;
  onStrikeFishing?: () => void;
  onCancelFishing?: () => void;
  ownedWearables?: string[];
  equippedGear?: EquippedGear;
  onToggleEquipWearable?: (id: string) => void;
  touchMode?: TouchControlMode;
  onChangeTouchMode?: (mode: TouchControlMode) => void;
  supporterTier?: SupporterTier;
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
      style={{
        touchAction: 'none',
        WebkitTapHighlightColor: 'transparent',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
      }}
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
 * - Slide your thumb seamlessly between Left and Right without lifting your finger!
 * - Also supports two-finger quick direction override.
 */
function GrowtopiaWalkPad({ sizeClass, onDirectionChange }: GrowtopiaWalkPadProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef<Map<number, -1 | 1>>(new Map());
  const touchesRef = useRef<Map<number, -1 | 1>>(new Map());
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

  const recomputeFromActive = () => {
    if (pointersRef.current.size === 0 && touchesRef.current.size === 0) {
      commitDir(0);
      return;
    }
    let latest: -1 | 1 = 1;
    for (const val of pointersRef.current.values()) {
      latest = val;
    }
    for (const val of touchesRef.current.values()) {
      latest = val;
    }
    commitDir(latest);
  };

  useEffect(() => {
    const onWinMove = (e: PointerEvent) => {
      if (!pointersRef.current.has(e.pointerId)) return;
      const prev = pointersRef.current.get(e.pointerId) ?? -1;
      const next = resolveDirFromX(e.clientX, prev);
      if (next !== prev) {
        pointersRef.current.set(e.pointerId, next);
        recomputeFromActive();
      }
    };
    const onWinUp = (e: PointerEvent) => {
      if (pointersRef.current.delete(e.pointerId)) {
        recomputeFromActive();
      }
    };
    const onBlur = () => {
      if (pointersRef.current.size > 0 || touchesRef.current.size > 0 || lastDirRef.current !== 0) {
        pointersRef.current.clear();
        touchesRef.current.clear();
        commitDir(0);
      }
    };
    window.addEventListener('pointermove', onWinMove, true);
    window.addEventListener('pointerup', onWinUp, true);
    window.addEventListener('pointercancel', onWinUp, true);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('pointermove', onWinMove, true);
      window.removeEventListener('pointerup', onWinUp, true);
      window.removeEventListener('pointercancel', onWinUp, true);
      window.removeEventListener('blur', onBlur);
      pointersRef.current.clear();
      touchesRef.current.clear();
      if (lastDirRef.current !== 0) {
        lastDirRef.current = 0;
        cbRef.current(0);
      }
    };
  }, []);

  const handlePadDown = (e: React.PointerEvent<HTMLElement>, hint?: -1 | 1) => {
    e.preventDefault();
    e.stopPropagation();
    const d = hint ?? resolveDirFromX(e.clientX, -1);
    pointersRef.current.set(e.pointerId, d);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore in synthetic environments; window pointer listeners still track it
    }
    commitDir(d);
  };

  const handlePadMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    e.preventDefault();
    e.stopPropagation();
    const prev = pointersRef.current.get(e.pointerId) ?? -1;
    const next = resolveDirFromX(e.clientX, prev);
    if (next !== prev) {
      pointersRef.current.set(e.pointerId, next);
      recomputeFromActive();
    }
  };

  const handlePadUp = (e: React.PointerEvent<HTMLElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    e.stopPropagation();
    pointersRef.current.delete(e.pointerId);
    recomputeFromActive();
  };

  // Fallback TouchEvents only when PointerEvents are not active (e.g. legacy mobile WebViews)
  const handleTouchStart = (e: React.TouchEvent<HTMLElement>, hint?: -1 | 1) => {
    if (pointersRef.current.size > 0) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const d = hint ?? resolveDirFromX(t.clientX, -1);
      touchesRef.current.set(t.identifier, d);
    }
    recomputeFromActive();
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    if (touchesRef.current.size === 0) return;
    let changed = false;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (!touchesRef.current.has(t.identifier)) continue;
      const prev = touchesRef.current.get(t.identifier) ?? -1;
      const next = resolveDirFromX(t.clientX, prev);
      if (next !== prev) {
        touchesRef.current.set(t.identifier, next);
        changed = true;
      }
    }
    if (changed) recomputeFromActive();
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    if (touchesRef.current.size === 0) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      touchesRef.current.delete(e.changedTouches[i].identifier);
    }
    recomputeFromActive();
  };

  const lockStyle: React.CSSProperties = {
    touchAction: 'none',
    WebkitTapHighlightColor: 'transparent',
    WebkitUserSelect: 'none',
    WebkitTouchCallout: 'none',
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
      onTouchStart={(e) => handleTouchStart(e)}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className="fixed bottom-2.5 left-2.5 z-10 pointer-events-auto flex items-center gap-2 touch-none select-none"
      style={lockStyle}
    >
      <button
        type="button"
        tabIndex={-1}
        data-testid="touch-left"
        data-active={dirState === -1 ? 'true' : 'false'}
        aria-label="Gerak Kiri"
        onPointerDown={(e) => handlePadDown(e, -1)}
        onPointerMove={handlePadMove}
        onPointerUp={handlePadUp}
        onPointerCancel={handlePadUp}
        onTouchStart={(e) => handleTouchStart(e, -1)}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        className={`gt-touch-btn ${sizeClass} rounded-xl flex items-center justify-center cursor-pointer select-none touch-none ${
          dirState === -1 ? 'scale-95 brightness-125' : ''
        }`}
        style={lockStyle}
      >
        <ArrowLeft className="w-6 h-6 pointer-events-none" />
      </button>
      <button
        type="button"
        tabIndex={-1}
        data-testid="touch-right"
        data-active={dirState === 1 ? 'true' : 'false'}
        aria-label="Gerak Kanan"
        onPointerDown={(e) => handlePadDown(e, 1)}
        onPointerMove={handlePadMove}
        onPointerUp={handlePadUp}
        onPointerCancel={handlePadUp}
        onTouchStart={(e) => handleTouchStart(e, 1)}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        className={`gt-touch-btn ${sizeClass} rounded-xl flex items-center justify-center cursor-pointer select-none touch-none ${
          dirState === 1 ? 'scale-95 brightness-125' : ''
        }`}
        style={lockStyle}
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
  const hasCoarseMedia =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const hasTouchPoints =
    typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0;
  return { w: window.innerWidth, h: window.innerHeight, coarse: hasCoarseMedia || hasTouchPoints };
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
  fishCatchBanner,
  onDismissFishCatch,
  onStrikeFishing,
  onCancelFishing,
  ownedWearables = [],
  equippedGear = {},
  onToggleEquipWearable,
  touchMode,
  onChangeTouchMode,
  supporterTier = 'none',
}: HudOverlayProps) {
  const [draft, setDraft] = useState('');
  const [drawerFilter, setDrawerFilter] = useState<DrawerFilter>('all');
  const [drawerQuery, setDrawerQuery] = useState('');
  const [vp, setVp] = useState(readViewportMetrics);
  const [localTouchMode, setLocalTouchMode] = useState<TouchControlMode>('auto');
  const effectiveTouchMode = touchMode ?? localTouchMode;
  const [drawerSizeMode, setDrawerSizeMode] = useState<'half' | 'tall'>('half');
  const [dragDrawerPx, setDragDrawerPx] = useState<number | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startY: number;
    startHeightPx: number;
    moved: boolean;
    wasExpanded: boolean;
  } | null>(null);
  const lastTapRef = useRef<{ blockId: number; at: number } | null>(null);
  const lastRodTapRef = useRef<{ rodId: string; at: number } | null>(null);
  const lastGearTapRef = useRef<{ gearId: string; at: number } | null>(null);
  const [selectedRodId, setSelectedRodId] = useState<string | null>(null);
  const [selectedGearId, setSelectedGearId] = useState<string | null>(null);
  const [qtyPrompt, setQtyPrompt] = useState<{
    mode: 'drop' | 'trash';
    blockId: number;
    value: string;
  } | null>(null);

  useEffect(() => {
    if (!inventoryExpanded) {
      setQtyPrompt(null);
      setSelectedGearId(null);
    }
  }, [inventoryExpanded]);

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
  const showTouchControls =
    effectiveTouchMode === 'on' ? true : effectiveTouchMode === 'off' ? false : autoTouch;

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

  const ownedRods = useMemo(() => {
    const rods = WEARABLE_CATALOG.filter(
      (w) => w.subtype === 'rod' && ownedWearables.includes(w.id)
    ).sort((a, b) => a.rarity - b.rarity);
    if (rods.length > 0) return rods;
    const starterRod = getWearable('rod_wood');
    return starterRod ? [starterRod] : [];
  }, [ownedWearables]);

  const activeEquippedRod = useMemo(() => {
    const hand = getWearable(equippedGear.hand);
    return hand?.subtype === 'rod' ? hand : null;
  }, [equippedGear.hand]);

  const dockRod = useMemo(() => {
    if (activeEquippedRod) return activeEquippedRod;
    if (ownedRods.length === 0) return null;
    return ownedRods[ownedRods.length - 1];
  }, [activeEquippedRod, ownedRods]);

  const selectedRodDef = useMemo(() => {
    if (!selectedRodId) return null;
    const item = getWearable(selectedRodId);
    return item?.subtype === 'rod' ? item : null;
  }, [selectedRodId]);

  const selectedGearDef = useMemo(() => {
    if (drawerFilter !== 'gear' || !selectedGearId) return null;
    return getWearable(selectedGearId) ?? null;
  }, [drawerFilter, selectedGearId]);

  const defaultExpandedPx = Math.round(
    vp.h *
      (drawerSizeMode === 'tall'
        ? isShortLandscape
          ? 0.82
          : 0.74
        : isShortLandscape
        ? 0.72
        : isPortrait
        ? 0.54
        : 0.48)
  );
  const effectiveExpandedPx =
    dragDrawerPx !== null
      ? Math.max(72, Math.min(Math.round(vp.h * 0.84), dragDrawerPx))
      : isShortLandscape || isPortrait || drawerSizeMode === 'tall'
      ? defaultExpandedPx
      : Math.min(430, defaultExpandedPx);

  const handleInventoryHandlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const startHeightPx = inventoryExpanded ? effectiveExpandedPx : 68;
    dragRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startHeightPx,
      moved: false,
      wasExpanded: inventoryExpanded,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic capture errors
    }
  };

  const handleInventoryHandlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const deltaY = d.startY - e.clientY; // positive = drag UP
    if (Math.abs(deltaY) >= 7) {
      d.moved = true;
    }
    if (!d.moved) return;
    const nextPx = Math.max(56, Math.min(Math.round(vp.h * 0.84), d.startHeightPx + deltaY));
    setDragDrawerPx(nextPx);
  };

  const handleInventoryHandlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const deltaY = d.startY - e.clientY;
    const finalPx = d.startHeightPx + deltaY;
    dragRef.current = null;
    setDragDrawerPx(null);
    e.currentTarget.blur();

    if (!d.moved) {
      onToggleInventoryExpanded();
      return;
    }

    if (d.wasExpanded) {
      if (finalPx < Math.min(180, vp.h * 0.25) || deltaY < -110) {
        setDrawerSizeMode('half');
        onToggleInventoryExpanded();
      } else if (finalPx > vp.h * 0.6) {
        setDrawerSizeMode('tall');
      } else {
        setDrawerSizeMode('half');
      }
    } else {
      if (deltaY > 42 || finalPx > 140) {
        setDrawerSizeMode(finalPx > vp.h * 0.6 ? 'tall' : 'half');
        onToggleInventoryExpanded();
      }
    }
  };

  const hpVal = Math.max(0, Math.round(hud.hp ?? 100));
  const hpMax = Math.max(1, Math.round(hud.maxHp ?? 100));
  const hpRatio = Math.max(0, Math.min(1, hpVal / hpMax));
  const hpHearts = [0, 1, 2].map((i) => hpVal > (i * hpMax) / 3);
  const catchRarityStyle = fishCatchBanner ? getItemRarityStyle(fishCatchBanner.rarity) : null;
  const catchBonusDef = fishCatchBanner?.bonusBlockId ? getBlock(fishCatchBanner.bonusBlockId) : null;
  const showDrawerLive = inventoryExpanded || (dragDrawerPx !== null && dragDrawerPx > 105);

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
        data-tile={`${hud.tileX},${hud.tileY}`}
        className={`fixed top-0 left-0 right-0 flex items-start justify-between gap-2 ${
          isShortLandscape ? 'p-1.5 px-2.5' : 'p-2 sm:p-3.5'
        }`}
      >
        {/* Top-Left World Name & HP Plaque (Authentic Growtopia Placement) */}
        <div className="pointer-events-auto flex flex-col gap-1 min-w-0 max-w-[52vw] sm:max-w-none">
          <div
            className={`gt-drawer rounded-lg flex items-center gap-2 sm:gap-2.5 ${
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
                <span className="font-display font-extrabold text-xs sm:text-base tracking-wide text-[#FFF7E1] group-hover:text-[#FEF08A] truncate max-w-[88px] sm:max-w-[165px] gv-text-stroke">
                  {hud.worldName}
                </span>
              </div>
              {!isShortLandscape && (
                <div className="text-[10px] sm:text-[11px] text-[#CFF4FF] leading-tight whitespace-nowrap truncate max-w-[125px] sm:max-w-none flex items-center gap-1">
                  {supporterTier === 'super_supporter' && (
                    <span className="font-mono-num text-[9.5px] font-black text-[#FEF08A] gv-text-stroke">
                      [SS]
                    </span>
                  )}
                  {supporterTier === 'supporter' && (
                    <span className="font-mono-num text-[9.5px] font-black text-[#7DD3FC] gv-text-stroke">
                      [SUP]
                    </span>
                  )}
                  <span
                    style={{
                      color:
                        supporterTier === 'super_supporter'
                          ? '#FDE047'
                          : supporterTier === 'supporter' && role === 'player'
                            ? '#7DD3FC'
                            : roleMeta.nameColor,
                    }}
                    className={
                      supporterTier === 'super_supporter'
                        ? 'font-display font-black text-[12px] sm:text-[13px] tracking-wide'
                        : 'font-bold'
                    }
                  >
                    {playerName}
                  </span>
                  <span className="hidden md:inline">
                    <span className="mx-1 opacity-70" aria-hidden="true">·</span>
                    <span style={{ color: roleMeta.color }} className="font-semibold">
                      {roleMeta.label}
                    </span>
                  </span>
                </div>
              )}
            </button>

            <div className="h-6 w-px bg-[#071924]" aria-hidden="true" />

            {/* Compact Player HP Hearts & Bar */}
            <div
              className={`flex flex-col justify-center gap-0.5 shrink-0 ${
                hpRatio <= 0.35 && hpVal > 0 ? 'animate-pulse' : ''
              }`}
              title={`Nyawa: ${hpVal}/${hpMax} HP (Hati-hati Lava & Death Spikes!)`}
              aria-label={`Nyawa ${hpVal} dari ${hpMax}`}
            >
              <div className="flex items-center gap-0.5">
                {hpHearts.map((filled, idx) => (
                  <Heart
                    key={idx}
                    className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
                      filled
                        ? 'text-[#F87171] fill-[#EF4444]'
                        : 'text-[#334155] fill-[#0F172A]'
                    }`}
                  />
                ))}
              </div>
              {!isShortLandscape && (
                <div className="w-12 sm:w-14 h-1.5 rounded-full bg-[#071924] overflow-hidden border border-[#071924]">
                  <div
                    className="h-full transition-[width] duration-150"
                    style={{
                      width: `${Math.round(hpRatio * 100)}%`,
                      backgroundColor:
                        hpRatio > 0.5 ? '#22C55E' : hpRatio > 0.25 ? '#F59E0B' : '#EF4444',
                    }}
                  />
                </div>
              )}
            </div>
          </div>

          {!isPortrait && !isShortLandscape && (
            <div className="hidden lg:flex items-center gap-1.5 px-1 text-[10.5px] font-semibold text-[#F1F5F9] gv-text-stroke">
              <span>{hud.isLocked ? `Locked: ${hud.ownerName}` : 'Open World'}</span>
              <span aria-hidden="true">·</span>
              <span>{isCloudSynced ? 'Cloud Sync' : 'Lokal'}</span>
              <span aria-hidden="true">·</span>
              <span>{isVaultSignedIn ? 'GrowID' : 'Guest'}</span>
            </div>
          )}
        </div>

        {/* Top-Right Iconic Growtopia Gem Counter Plaque + Utility Icons + Menu Button */}
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5">
            {/* Classic Top-Right Growtopia Gem Counter Box (clickable -> Store) */}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenModal('shop');
              }}
              className={`gt-gem-box rounded-lg flex items-center gap-1.5 shrink-0 cursor-pointer group focus-visible:outline-2 focus-visible:outline-[#10B981] ${
                isShortLandscape || isPortrait ? 'px-2 py-1' : 'px-2.5 py-1.5'
              }`}
              title="Buka Toko Gem (/shop)"
              aria-label={`Saldo ${gems} gems, klik untuk buka Toko Gem`}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" aria-hidden="true">
                <polygon points="12,2 21,12 12,22 3,12" fill="#071924" />
                <polygon points="12,4.5 18.5,12 12,19.5 5.5,12" fill="#10B981" />
                <polygon points="12,4.5 15.2,12 12,15.5 8.8,12" fill="#6EE7B7" />
                <rect x="9" y="8" width="2.5" height="2.5" fill="#FFFFFF" />
              </svg>
              <span className="font-mono-num font-bold text-xs sm:text-sm text-[#A7F3D0] group-hover:text-white gv-text-stroke leading-none">
                {Math.round(gems).toLocaleString('id-ID')}
              </span>
              <span
                className="w-4 h-4 rounded-[4px] gt-btn-green flex items-center justify-center text-[11px] font-black leading-none shrink-0"
                aria-hidden="true"
              >
                +
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenModal('assets');
              }}
              className={`gt-btn-cyan ${utilBtnSize} rounded-lg hidden sm:flex items-center justify-center cursor-pointer`}
              title="Katalog Blok & Seed (B)"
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
              title="Select World / Pindah World (G)"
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
              className={`gt-btn-cyan ${utilBtnSize} rounded-lg hidden sm:flex items-center justify-center cursor-pointer`}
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
                const next: TouchControlMode = showTouchControls ? 'off' : 'on';
                if (onChangeTouchMode) {
                  onChangeTouchMode(next);
                } else {
                  setLocalTouchMode(next);
                }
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
                  className={`${utilBtnSize} rounded-lg hidden md:flex items-center justify-center cursor-pointer ${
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
                  className={`gt-btn-cyan ${utilBtnSize} rounded-lg hidden md:flex items-center justify-center cursor-pointer`}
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

            {/* Iconic Top-Right Growtopia Menu Button */}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className={`gt-btn-cyan ${utilBtnSize} rounded-lg flex items-center justify-center cursor-pointer`}
              title="Menu (Esc / P)"
              aria-label="Buka Menu"
            >
              <Menu className="w-4.5 h-4.5 stroke-[2.75]" />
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

      {/* ==================== SUPER-BROADCAST / MOD / GLOBAL CATCH BANNER ==================== */}
      {broadcastBanner && (
        <div
          data-testid="broadcast-banner"
          className="fixed top-[118px] xl:top-[96px] left-1/2 -translate-x-1/2 z-20 pointer-events-none max-w-[94vw] sm:max-w-2xl px-2"
        >
          <div
            className={`px-3.5 py-1.5 rounded-lg border-2 text-xs font-bold text-center gv-text-stroke flex items-center justify-center gap-2 ${
              broadcastBanner.scope === 'mythic'
                ? 'border-[#FDE047] text-[#FFFBEB] shadow-[0_0_26px_rgba(236,72,153,0.75),0_4px_0_#071924]'
                : broadcastBanner.scope === 'legendary'
                ? 'border-[#FDE047] text-[#FEF9C3] shadow-[0_0_22px_rgba(245,158,11,0.72),0_4px_0_#071924]'
                : broadcastBanner.scope === 'server'
                ? 'border-[#071924] bg-[#B45309] text-[#FEF08A] shadow-[0_4px_0_rgba(7,25,36,0.65)]'
                : broadcastBanner.scope === 'mod'
                ? 'border-[#071924] bg-[#0369A1] text-[#E0F2FE] shadow-[0_4px_0_rgba(7,25,36,0.65)]'
                : 'border-[#071924] bg-[#155E75] text-[#CFFAFE] shadow-[0_4px_0_rgba(7,25,36,0.65)]'
            }`}
            style={
              broadcastBanner.scope === 'mythic'
                ? {
                    background:
                      'linear-gradient(90deg, rgba(131,24,67,0.96) 0%, rgba(49,46,129,0.96) 50%, rgba(157,23,77,0.96) 100%)',
                  }
                : broadcastBanner.scope === 'legendary'
                ? {
                    background:
                      'linear-gradient(90deg, rgba(146,64,14,0.96) 0%, rgba(120,53,15,0.96) 50%, rgba(180,83,9,0.96) 100%)',
                  }
                : undefined
            }
          >
            {broadcastBanner.fishId && (
              <span className="shrink-0 w-6 h-6 rounded bg-[rgba(7,25,36,0.65)] border border-[#FDE047]/80 flex items-center justify-center">
                <PixelFishIcon fishId={broadcastBanner.fishId} size={22} />
              </span>
            )}
            <div className="min-w-0 leading-snug">
              <span
                className={`uppercase tracking-wider mr-1.5 font-extrabold ${
                  broadcastBanner.scope === 'mythic'
                    ? 'text-[#F472B6]'
                    : broadcastBanner.scope === 'legendary'
                    ? 'text-[#FDE047]'
                    : 'opacity-90'
                }`}
              >
                {broadcastBanner.scope === 'mythic'
                  ? '[GLOBAL · MYTHIC]'
                  : broadcastBanner.scope === 'legendary'
                  ? '[GLOBAL · LEGENDARY]'
                  : broadcastBanner.scope === 'server'
                  ? '[OWNER]'
                  : broadcastBanner.scope === 'mod'
                  ? '[MOD]'
                  : '[SB]'}
              </span>
              <span className="text-white mr-1">{broadcastBanner.sender}</span>
              <span>{broadcastBanner.text}</span>
            </div>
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

      {/* ==================== AUTHENTIC TOP-CENTER GROWTOPIA PULL-DOWN CHAT ==================== */}
      {!inventoryExpanded && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-15 flex flex-col items-center ${
            chatOpen
              ? 'top-[54px] xl:top-0 w-[min(94vw,490px)]'
              : isShortLandscape
              ? 'top-[44px] xl:top-0 w-[min(56vw,340px)]'
              : 'top-[52px] xl:top-0 w-[min(90vw,460px)]'
          }`}
        >
          {chatOpen ? (
            <div className="pointer-events-auto relative w-full flex flex-col items-center">
              <div className="gt-drawer w-full rounded-b-lg border-t-0 p-2 space-y-1.5">
                {recentMessages.length > 0 && (
                  <div className="max-h-36 overflow-y-auto gv-scroll px-1 text-[11px] space-y-0.5">
                    {recentMessages.map((msg) => (
                      <div key={msg.id} className="leading-snug break-words">
                        {msg.kind === 'chat' && (
                          <>
                            <span
                              className={
                                msg.supporterTier === 'super_supporter'
                                  ? 'font-display font-black text-[12.5px] mr-1'
                                  : 'font-bold mr-1'
                              }
                              style={{
                                color:
                                  msg.supporterTier === 'super_supporter'
                                    ? '#FDE047'
                                    : msg.supporterTier === 'supporter' && (!msg.role || msg.role === 'player')
                                      ? '#7DD3FC'
                                      : msg.role
                                        ? ROLE_META[msg.role].nameColor
                                        : '#F3EAD8',
                              }}
                            >
                              {msg.supporterTier === 'super_supporter'
                                ? '[SS] '
                                : msg.supporterTier === 'supporter'
                                  ? '[SUP] '
                                  : ''}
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
                        {msg.kind === 'global' && (
                          <span
                            className={`inline-block rounded px-1 py-0.5 font-bold ${
                              msg.badge === 'MYTHIC'
                                ? 'bg-[rgba(131,24,67,0.8)] border border-[#F472B6]/80 text-[#FFFBEB]'
                                : 'bg-[rgba(120,53,15,0.82)] border border-[#FDE047]/80 text-[#FEF9C3]'
                            }`}
                          >
                            <span
                              className={`font-extrabold mr-1 ${
                                msg.badge === 'MYTHIC' ? 'text-[#F472B6]' : 'text-[#FDE047]'
                              }`}
                            >
                              [GLOBAL]
                            </span>
                            {msg.text}
                          </span>
                        )}
                        {msg.kind === 'system' && (
                          <span className="text-[#D9F4FF]">{msg.text}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {suggestions.length === 0 && (
                  <div
                    data-testid="quick-emote-bar"
                    className="flex items-center gap-1 overflow-x-auto pt-1 border-t border-[#87ECFF]/25"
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

                <form onSubmit={handleSend} className="flex items-center gap-1.5">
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
                    placeholder="Chat, /fish, /dance, /sb, /help..."
                    aria-label="Input chat dan command"
                    className="gt-input flex-1 text-xs px-2.5 py-1.5 rounded font-mono-num min-w-0"
                  />
                  <button
                    type="submit"
                    aria-label="Kirim chat atau command"
                    className="gt-btn-green px-3 py-1.5 rounded text-xs font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </form>
              </div>

              {/* Inverted Growtopia pull-up close handle tab */}
              <button
                type="button"
                onClick={() => onSetChatOpen(false)}
                className="gt-handle-bottom px-5 py-0.5 text-[10px] font-extrabold text-[#FFF7C2] gv-text-stroke flex items-center gap-1 cursor-pointer"
                aria-label="Tutup console chat"
              >
                <ChevronUp className="w-3 h-3" />
                <span>Tutup Chat</span>
              </button>

              {/* Downward-opening Slash Command Autocomplete */}
              {suggestions.length > 0 && (
                <div className="absolute top-full mt-1 left-0 right-0 gt-drawer rounded-md p-1 space-y-0.5 text-[11px] z-25">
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
            </div>
          ) : (
            <>
              {recentMessages.length > 0 && !isShortLandscape && (
                <div className="w-full rounded-b-md bg-[rgba(7,25,37,0.46)] px-2.5 py-1 text-[10.5px] sm:text-[11px] space-y-0.5 pointer-events-none border-x border-b border-[#071924]/55">
                  {recentMessages.slice(-2).map((msg) => (
                    <div key={msg.id} className="leading-snug truncate gv-text-stroke">
                      {msg.kind === 'chat' && (
                        <>
                          <span
                            className="font-bold mr-1"
                            style={{
                              color:
                                msg.supporterTier === 'super_supporter'
                                  ? '#FDE047'
                                  : msg.supporterTier === 'supporter' && (!msg.role || msg.role === 'player')
                                    ? '#7DD3FC'
                                    : msg.role
                                      ? ROLE_META[msg.role].nameColor
                                      : '#F3EAD8',
                            }}
                          >
                            {msg.supporterTier === 'super_supporter'
                              ? '[SS] '
                              : msg.supporterTier === 'supporter'
                                ? '[SUP] '
                                : ''}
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
                      {msg.kind === 'global' && (
                        <span className="font-bold text-[#FEF9C3]">
                          <span className={msg.badge === 'MYTHIC' ? 'text-[#F472B6] mr-1' : 'text-[#FDE047] mr-1'}>
                            [GLOBAL]
                          </span>
                          {msg.text}
                        </span>
                      )}
                      {msg.kind === 'system' && (
                        <span className="text-[#D9F4FF]">{msg.text}</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSetChatOpen(true);
                }}
                className="pointer-events-auto gt-handle-bottom px-4 py-0.5 text-[10.5px] font-extrabold text-white flex items-center gap-1.5 cursor-pointer gv-text-stroke"
                aria-label="Buka console chat dan command"
              >
                <MessageSquare className="w-3 h-3 text-[#FFE66D]" />
                <span>Chat</span>
                <span className="font-mono-num text-[#CFF4FF] text-[9.5px]">[/]</span>
                <ChevronDown className="w-3 h-3 text-[#FFE66D]" />
              </button>
            </>
          )}
        </div>
      )}

      {/* ==================== DRAMATIC DEATH & RESPAWN OVERLAY ==================== */}
      {hud.isDead && (
        <div
          className="fixed inset-0 z-30 gt-death-vignette flex items-center justify-center p-4 pointer-events-none"
          role="status"
          aria-live="assertive"
        >
          <div className="gt-dialog rounded-2xl px-6 py-5 max-w-sm w-full text-center border-2 border-[#EF4444] shadow-[0_0_40px_rgba(239,68,68,0.55)]">
            <div className="w-12 h-12 rounded-xl bg-[#7F1D1D] border-2 border-[#FCA5A5] mx-auto mb-2.5 flex items-center justify-center">
              <Skull className="w-7 h-7 text-[#FECACA]" />
            </div>
            <div className="font-display font-extrabold text-2xl text-[#FECACA] gv-text-stroke tracking-wide">
              KAMU MATI!
            </div>
            <div className="text-xs text-[#FEE2E2] font-semibold mt-1">
              {hud.deathCause || 'Terkena bahaya world'}
            </div>
            <div className="mt-3 text-[11.5px] font-mono-num font-bold text-[#FEF08A] bg-[rgba(7,25,36,0.75)] rounded-lg py-1.5 px-3 border border-[#EF4444]/60">
              Respawn di Main Door dalam {Math.max(0.1, hud.respawnTimer ?? 1.5).toFixed(1)}d...
            </div>
          </div>
        </div>
      )}

      {/* ==================== DRAMATIC RARITY-SCALED FISH CATCH BANNER ==================== */}
      {fishCatchBanner && catchRarityStyle && (
        <div
          key={fishCatchBanner.id}
          onClick={onDismissFishCatch}
          role="status"
          aria-live="polite"
          className={`fixed top-[120px] xl:top-[104px] left-1/2 z-30 pointer-events-auto cursor-pointer max-w-[92vw] ${
            fishCatchBanner.tier === 'mythic' || fishCatchBanner.tier === 'legendary'
              ? 'gt-catch-mythic w-[340px] sm:w-[420px]'
              : fishCatchBanner.tier === 'epic'
              ? 'gt-catch-banner w-[310px] sm:w-[375px]'
              : 'gt-catch-banner w-[270px] sm:w-[330px]'
          }`}
        >
          <div
            className="relative overflow-hidden rounded-xl border-2 px-4 py-3 text-center"
            style={{
              borderColor: catchRarityStyle.borderColor,
              background:
                fishCatchBanner.tier === 'mythic'
                  ? 'linear-gradient(135deg, rgba(88,16,66,0.97) 0%, rgba(30,27,75,0.97) 50%, rgba(120,24,78,0.97) 100%)'
                  : fishCatchBanner.tier === 'legendary'
                  ? 'linear-gradient(135deg, rgba(92,45,8,0.97) 0%, rgba(46,24,6,0.97) 55%, rgba(120,53,15,0.97) 100%)'
                  : fishCatchBanner.tier === 'epic'
                  ? 'linear-gradient(135deg, rgba(59,18,92,0.96) 0%, rgba(24,18,58,0.97) 100%)'
                  : 'linear-gradient(180deg, rgba(16,52,72,0.96) 0%, rgba(9,31,44,0.97) 100%)',
              boxShadow:
                fishCatchBanner.tier === 'mythic'
                  ? `0 0 36px ${catchRarityStyle.glowColor}, 0 0 12px rgba(253,224,71,0.7), 0 8px 0 #071924`
                  : fishCatchBanner.tier === 'legendary'
                  ? `0 0 28px ${catchRarityStyle.glowColor}, 0 6px 0 #071924`
                  : `0 0 18px ${catchRarityStyle.glowColor}, 0 5px 0 #071924`,
            }}
          >
            {fishCatchBanner.dramaticRays && <div className="gt-catch-rays" aria-hidden="true" />}

            <div className="relative z-10 flex items-center gap-3 text-left">
              <div
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl border-2 flex items-center justify-center shrink-0"
                style={{
                  borderColor: catchRarityStyle.borderColor,
                  backgroundColor: catchRarityStyle.badgeBg,
                  boxShadow: `inset 0 0 14px ${catchRarityStyle.glowColor}`,
                }}
              >
                <PixelFishIcon fishId={fishCatchBanner.fishId} size={48} />
              </div>
              <div className="min-w-0 flex-1">
                <div
                  className="text-[10px] font-display font-extrabold tracking-widest uppercase gv-text-stroke"
                  style={{ color: catchRarityStyle.textColor }}
                >
                  {fishCatchBanner.headline} · {catchRarityStyle.label} (R{fishCatchBanner.rarity})
                </div>
                <div className="font-display font-extrabold text-base sm:text-lg text-[#FFF7E1] gv-text-stroke truncate leading-tight">
                  {fishCatchBanner.name}
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] font-mono-num font-bold">
                  <span className="text-[#BAE6FD]">{fishCatchBanner.weight} lb</span>
                  <span className="text-[#6EE7B7]">
                    +{fishCatchBanner.gemsReward.toLocaleString('id-ID')} Gems
                  </span>
                  {catchBonusDef && (
                    <span className="inline-flex items-center gap-1 text-[#FEF08A]">
                      <BlockIcon blockId={catchBonusDef.id} size={14} />
                      <span>
                        +{fishCatchBanner.bonusBlockCount ?? 1}x {catchBonusDef.name}
                      </span>
                    </span>
                  )}
                </div>
                {(fishCatchBanner.tier === 'epic' ||
                  fishCatchBanner.tier === 'legendary' ||
                  fishCatchBanner.tier === 'mythic') && (
                  <p className="text-[10.5px] text-[#E2F4FC] mt-1 line-clamp-1">
                    {fishCatchBanner.description}
                  </p>
                )}
                {fishCatchBanner.globalAnnounce && (
                  <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[rgba(7,25,36,0.7)] border border-[#FDE047]/80 text-[9px] font-mono-num font-extrabold tracking-wider text-[#FDE047]">
                    <Globe className="w-2.5 h-2.5" />
                    <span>TERKIRIM KE GLOBAL CHAT</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== CONTEXTUAL FISHING ACTION BADGE ==================== */}
      {!showDrawerLive && !hud.isDead && hud.fishingState === 'bite' && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-20 pointer-events-auto ${
            showTouchControls && isPortrait ? 'bottom-[196px]' : 'bottom-[136px]'
          }`}
        >
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onStrikeFishing?.();
            }}
            className="gt-btn-orange px-5 py-2 rounded-xl text-sm font-display font-extrabold flex items-center gap-2 cursor-pointer animate-bounce shadow-[0_0_24px_rgba(253,224,71,0.75)]"
          >
            <PixelRodIcon rodId={dockRod?.id ?? 'rod_wood'} size={18} />
            <span>TARIK IKAN! [R / Klik]</span>
          </button>
        </div>
      )}

      {!showDrawerLive && !hud.isDead && hud.fishingState === 'waiting' && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-15 pointer-events-auto flex items-center gap-1.5 ${
            showTouchControls && isPortrait ? 'bottom-[196px]' : 'bottom-[136px]'
          }`}
        >
          <div className="gt-drawer px-3 py-1 rounded-lg text-[11px] font-bold text-[#BAE6FD] flex items-center gap-1.5 gv-text-stroke">
            <PixelRodIcon rodId={dockRod?.id ?? 'rod_wood'} size={16} />
            <span>Menunggu ikan menggigit...</span>
          </div>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onCancelFishing?.();
            }}
            aria-label="Batalkan memancing"
            className="gt-btn-cyan w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Door Enter Badge is rendered inside hud-hotbar stack below to guarantee zero overlap */}

      {/* ==================== GROWTOPIA PULL-UP INVENTORY DRAWER ==================== */}
      {showDrawerLive ? (
        <div
          data-testid="gt-inventory-drawer"
          className="fixed bottom-0 left-0 right-0 z-20 pointer-events-auto flex flex-col items-center px-1.5 sm:px-4 gt-drawer-enter"
        >
          {/* Classic Growtopia Draggable Pull Handle (drag up/down or tap to close) */}
          <button
            type="button"
            data-testid="gt-inventory-handle"
            onPointerDown={handleInventoryHandlePointerDown}
            onPointerMove={handleInventoryHandlePointerMove}
            onPointerUp={handleInventoryHandlePointerUp}
            onPointerCancel={handleInventoryHandlePointerUp}
            className="gt-handle px-6 py-1 rounded-t-xl text-xs font-display font-extrabold flex flex-col items-center gap-0.5 cursor-ns-resize touch-none select-none gv-text-stroke"
            aria-label="Tarik turun atau ketuk untuk menutup tas inventory"
          >
            <span className="w-9 h-1 rounded-full bg-[#B8F1FF]/85 block" aria-hidden="true" />
            <span className="flex items-center gap-1.5">
              <ChevronDown className="w-3.5 h-3.5 text-[#FEF08A]" />
              <span>
                Tas Growtopia ({backpack.length}/{MAX_BACKPACK_SLOTS})
              </span>
            </span>
          </button>

          {/* Expanded Classic Growtopia Cyan-Blue Drawer */}
          <div
            style={{ height: `${effectiveExpandedPx}px` }}
            className={`gt-drawer w-full max-w-4xl rounded-t-xl flex flex-col overflow-hidden ${
              dragDrawerPx === null ? 'gt-drawer-smooth' : ''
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
                    ['gear', 'Gear'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setDrawerFilter(key);
                      if (key !== 'gear') setSelectedGearId(null);
                    }}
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

            {/* Square Tile Grid (Fist + Wrench + Fishing Rod + Backpack Items OR Owned Wearables Gear) */}
            <div className="flex-1 overflow-y-auto gv-scroll p-2.5 sm:p-3">
              {drawerFilter === 'gear' ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#CFF4FF]">
                    <span>
                      1x tap untuk info · <strong className="text-[#FFE66D]">2x tap Pakai / Lepas</strong> ({ownedWearables.length}/{WEARABLE_CATALOG.length} gear)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onToggleInventoryExpanded();
                        onOpenModal('avatar');
                      }}
                      className="gt-btn-green px-2.5 py-1 rounded text-[10.5px] font-extrabold cursor-pointer whitespace-nowrap"
                    >
                      Wardrobe &amp; Beli
                    </button>
                  </div>
                  <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-10 gap-1.5">
                    {WEARABLE_CATALOG.filter((item) => {
                      if (!ownedWearables.includes(item.id)) return false;
                      const q = drawerQuery.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        item.name.toLowerCase().includes(q) ||
                        item.slot.toLowerCase().includes(q) ||
                        (item.subtype?.toLowerCase().includes(q) ?? false)
                      );
                    }).map((item) => {
                      const isEquipped = equippedGear[item.slot] === item.id;
                      const isInspected = selectedGearId === item.id;
                      const rStyle = getItemRarityStyle(item.rarity);
                      const slotMeta = WEARABLE_SLOT_META.find((s) => s.slot === item.slot);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            const now = Date.now();
                            setSelectedGearId(item.id);
                            setQtyPrompt(null);
                            if (
                              lastGearTapRef.current &&
                              lastGearTapRef.current.gearId === item.id &&
                              now - lastGearTapRef.current.at < 320
                            ) {
                              lastGearTapRef.current = null;
                              onToggleEquipWearable?.(item.id);
                            } else {
                              lastGearTapRef.current = { gearId: item.id, at: now };
                            }
                          }}
                          title={`${item.name} · ${item.subtype === 'rod' ? 'Rod' : slotMeta?.shortLabel ?? item.slot} · ${rStyle.label} R${item.rarity}${isEquipped ? ' (TERPAKAI · 2x tap lepas)' : ' (2x tap pakai)'}`}
                          aria-label={`${item.name}, ${isEquipped ? 'sedang dipakai' : 'belum dipakai'}`}
                          style={
                            !isInspected && !isEquipped && item.rarity > 25
                              ? {
                                  borderColor: rStyle.borderColor,
                                  boxShadow: `inset 0 0 8px ${rStyle.glowColor}`,
                                }
                              : undefined
                          }
                          className={`relative aspect-square rounded-md flex items-center justify-center cursor-pointer transition ${
                            isInspected
                              ? 'gt-slot-active'
                              : isEquipped
                              ? 'gt-slot-worn'
                              : 'gt-slot hover:brightness-110'
                          }`}
                        >
                          {isEquipped && (
                            <span className="absolute top-0.5 left-0.5 px-1 rounded-[3px] bg-[#FFE14D] border border-[#071B27] text-[6.5px] font-black text-[#1E1302] leading-tight">
                              EQ
                            </span>
                          )}
                          <WearableIcon item={item} size={30} />
                          <span className="absolute bottom-0.5 right-1 font-mono-num font-bold text-[8px] text-[#E6F8FF] gv-text-stroke leading-none">
                            {item.subtype === 'rod' ? 'ROD' : (slotMeta?.shortLabel ?? item.slot).slice(0, 3).toUpperCase()}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
              <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-10 gap-1.5">
                {/* Fist */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRodId(null);
                    onSelectTool('fist', null);
                  }}
                  onDoubleClick={() => {
                    setSelectedRodId(null);
                    onSelectTool('fist', null);
                    onToggleInventoryExpanded();
                  }}
                  aria-label="Fist"
                  className={`relative aspect-square rounded-lg flex flex-col items-center justify-center cursor-pointer ${
                    toolMode === 'fist' && !selectedRodId ? 'gt-slot-active' : 'gt-slot'
                  }`}
                >
                  <GrowtopiaFistIcon className="w-6 h-6" />
                  <span className="text-[8.5px] font-bold text-[#FEF08A] mt-0.5">Fist</span>
                </button>

                {/* Wrench */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRodId(null);
                    onSelectTool('wrench', null);
                  }}
                  onDoubleClick={() => {
                    setSelectedRodId(null);
                    onSelectTool('wrench', null);
                    onToggleInventoryExpanded();
                  }}
                  aria-label="Wrench"
                  className={`relative aspect-square rounded-lg flex flex-col items-center justify-center cursor-pointer ${
                    toolMode === 'wrench' && !selectedRodId ? 'gt-slot-active' : 'gt-slot'
                  }`}
                >
                  <Wrench className="w-5 h-5 text-[#7CE2F7]" />
                  <span className="text-[8.5px] font-bold text-[#7CE2F7] mt-0.5">Wrench</span>
                </button>

                {/* Magplant 5000 Remote (when linked) */}
                {hud.activeRemote && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRodId(null);
                      onSelectTool('magplant_remote', null);
                    }}
                    onDoubleClick={() => {
                      setSelectedRodId(null);
                      onSelectTool('magplant_remote', null);
                      onToggleInventoryExpanded();
                    }}
                    aria-label="Magplant 5000 Remote"
                    className={`relative aspect-square rounded-lg flex flex-col items-center justify-center cursor-pointer ${
                      toolMode === 'magplant_remote' ? 'gt-slot-active' : 'gt-slot'
                    }`}
                  >
                    <Radio className="w-5 h-5 text-[#38BDF8]" />
                    <span className="text-[8.5px] font-bold text-[#A7F3D0] mt-0.5">Remote</span>
                    <span className="absolute bottom-0.5 right-1 font-mono-num font-bold text-[9px] text-[#FEF08A] gv-text-stroke leading-none">
                      {hud.activeRemote.itemCount}
                    </span>
                  </button>
                )}

                {/* Block-style Equipable Fishing Rod items (owned rods displayed right alongside blocks!) */}
                {drawerFilter === 'all' &&
                  ownedRods.map((rod) => {
                    const isEquipped = equippedGear.hand === rod.id;
                    const isInspected = selectedRodId === rod.id;
                    const rStyle = getItemRarityStyle(rod.rarity);
                    return (
                      <button
                        key={rod.id}
                        type="button"
                        onClick={() => {
                          const now = Date.now();
                          setSelectedRodId(rod.id);
                          onSelectTool(isEquipped ? 'rod' : 'fist', null);
                          if (
                            lastRodTapRef.current &&
                            lastRodTapRef.current.rodId === rod.id &&
                            now - lastRodTapRef.current.at < 320
                          ) {
                            lastRodTapRef.current = null;
                            onToggleEquipWearable?.(rod.id);
                            if (!isEquipped) {
                              onToggleInventoryExpanded();
                            }
                          } else {
                            lastRodTapRef.current = { rodId: rod.id, at: now };
                          }
                        }}
                        title={`${rod.name} · ${rStyle.label} R${rod.rarity} · ${
                          isEquipped ? 'TERPAKAI (2x klik untuk lepas)' : '2x klik untuk pakai'
                        }`}
                        aria-label={`${rod.name}, ${isEquipped ? 'sedang dipakai' : 'belum dipakai'}`}
                        style={
                          !isInspected && !isEquipped && rod.rarity > 25
                            ? {
                                borderColor: rStyle.borderColor,
                                boxShadow: `inset 0 0 8px ${rStyle.glowColor}`,
                              }
                            : undefined
                        }
                        className={`relative aspect-square rounded-md flex items-center justify-center cursor-pointer ${
                          isInspected
                            ? 'gt-slot-active'
                            : isEquipped
                            ? 'gt-slot-worn'
                            : 'gt-slot'
                        }`}
                      >
                        {isEquipped && (
                          <span className="absolute top-0.5 left-0.5 px-1 rounded-[3px] bg-[#FFE14D] border border-[#071B27] text-[6.5px] font-black text-[#1E1302] leading-tight">
                            EQ
                          </span>
                        )}
                        <PixelRodIcon rodId={rod.id} size={30} />
                        <span className="absolute bottom-0.5 right-1 font-mono-num font-bold text-[10px] text-[#FEF08A] gv-text-stroke leading-none">
                          1
                        </span>
                      </button>
                    );
                  })}

                {/* Backpack slots with rarity border colors + double-tap equip & close */}
                {filteredBackpack.map((slot) => {
                  const def = getBlock(slot.blockId);
                  if (!def) return null;
                  const active = toolMode === 'block' && selectedBlockId === slot.blockId;
                  const seed = isSeedId(slot.blockId);
                  const rStyle = getItemRarityStyle(def.rarity);
                  return (
                    <button
                      key={slot.blockId}
                      type="button"
                      onClick={() => {
                        const now = Date.now();
                        setSelectedRodId(null);
                        onSelectTool('block', slot.blockId);
                        if (
                          lastTapRef.current &&
                          lastTapRef.current.blockId === slot.blockId &&
                          now - lastTapRef.current.at < 320
                        ) {
                          lastTapRef.current = null;
                          onToggleInventoryExpanded();
                        } else {
                          lastTapRef.current = { blockId: slot.blockId, at: now };
                        }
                      }}
                      title={`${def.name} (x${slot.count}) · ${rStyle.label} R${def.rarity} · 2× klik untuk pakai`}
                      aria-label={`${def.name}, jumlah ${slot.count}`}
                      style={
                        !active
                          ? {
                              borderColor: rStyle.borderColor,
                              boxShadow:
                                def.rarity > 25
                                  ? `inset 0 0 8px ${rStyle.glowColor}`
                                  : undefined,
                            }
                          : undefined
                      }
                      className={`relative aspect-square rounded-lg flex items-center justify-center cursor-pointer ${
                        active ? 'gt-slot-active' : 'gt-slot'
                      }`}
                    >
                      {seed && (
                        def.seedOfWearable ? (
                          <span
                            className="absolute top-0.5 left-0.5 px-1 rounded bg-[#FDE047] border border-[#071924] text-[#071924] font-mono-num font-black text-[8px] leading-tight"
                            title="Gear Seed"
                          >
                            G
                          </span>
                        ) : (
                          <span
                            className="absolute top-1 left-1 w-2 h-2 rounded-full bg-[#34D399] border border-[#071924]"
                            title="Seed"
                          />
                        )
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
              )}
            </div>

            {/* Selected-Item Action Footer (classic Growtopia Pakai / Drop / Vault / Trash bar) */}
            <div className="px-2.5 sm:px-3.5 py-2 border-t-2 border-[#071924] bg-[rgba(9,35,51,0.92)] space-y-2 text-xs">
              {selectedDef && selectedSlot && qtyPrompt && qtyPrompt.blockId === selectedDef.id && (() => {
                const rawNum = Number.parseInt(qtyPrompt.value, 10);
                const parsedQty = Number.isFinite(rawNum)
                  ? Math.max(1, Math.min(selectedSlot.count, rawNum))
                  : 1;
                const isTrash = qtyPrompt.mode === 'trash';
                const gemRefund = isTrash
                  ? computeTrashGemRefund(selectedDef, parsedQty, supporterTier)
                  : 0;
                const submitQty = () => {
                  if (isTrash) {
                    onTrashItem(selectedDef.id, parsedQty);
                  } else {
                    onDropItem(selectedDef.id, parsedQty);
                  }
                  setQtyPrompt(null);
                };
                return (
                  <div
                    className={`rounded-lg p-2 border-2 flex flex-col gap-1.5 ${
                      isTrash
                        ? 'bg-[rgba(69,10,16,0.92)] border-[#EF4444]/70'
                        : 'bg-[rgba(12,48,70,0.96)] border-[#F59E0B]/70'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[11px] text-[#FFF7E1]">
                        {isTrash ? 'Buang (Trash)' : 'Jatuhkan (Drop)'}{' '}
                        <span className="text-[#FEF08A]">{selectedDef.name}</span>{' '}
                        <span className="font-mono-num text-[#9EB7C5]">(maks {selectedSlot.count})</span>
                      </span>
                      <div className="flex items-center gap-1 flex-wrap">
                        <input
                          type="number"
                          min={1}
                          max={selectedSlot.count}
                          inputMode="numeric"
                          value={qtyPrompt.value}
                          onChange={(e) => {
                            const cleaned = e.target.value.replace(/[^0-9]/g, '');
                            if (cleaned === '') {
                              setQtyPrompt({ ...qtyPrompt, value: '' });
                              return;
                            }
                            const clamped = Math.min(selectedSlot.count, Math.max(1, Number.parseInt(cleaned, 10)));
                            setQtyPrompt({ ...qtyPrompt, value: String(clamped) });
                          }}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              submitQty();
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              setQtyPrompt(null);
                            }
                          }}
                          aria-label="Jumlah item"
                          autoFocus
                          className="w-16 px-2 py-1 rounded bg-[#071924] border border-[#38BDF8]/60 text-white font-mono-num font-bold text-xs text-center focus:outline-none focus:border-[#FDE047]"
                        />
                        <button
                          type="button"
                          onClick={() => setQtyPrompt({ ...qtyPrompt, value: '1' })}
                          className="px-1.5 py-1 rounded bg-[#0E3349] hover:bg-[#164A68] text-[10px] font-mono-num font-bold text-[#E0F2FE] cursor-pointer"
                        >
                          1
                        </button>
                        {selectedSlot.count >= 10 && (
                          <button
                            type="button"
                            onClick={() => setQtyPrompt({ ...qtyPrompt, value: '10' })}
                            className="px-1.5 py-1 rounded bg-[#0E3349] hover:bg-[#164A68] text-[10px] font-mono-num font-bold text-[#E0F2FE] cursor-pointer"
                          >
                            10
                          </button>
                        )}
                        {selectedSlot.count >= 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setQtyPrompt({
                                ...qtyPrompt,
                                value: String(Math.max(1, Math.floor(selectedSlot.count / 2))),
                              })
                            }
                            className="px-1.5 py-1 rounded bg-[#0E3349] hover:bg-[#164A68] text-[10px] font-mono-num font-bold text-[#E0F2FE] cursor-pointer"
                          >
                            1/2
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setQtyPrompt({ ...qtyPrompt, value: String(selectedSlot.count) })}
                          className="px-1.5 py-1 rounded bg-[#0E3349] hover:bg-[#164A68] text-[10px] font-mono-num font-bold text-[#FEF08A] cursor-pointer"
                        >
                          Max
                        </button>
                        <button
                          type="button"
                          onClick={submitQty}
                          className={`px-2.5 py-1 rounded text-[11px] font-extrabold border border-[#071924] cursor-pointer ${
                            isTrash
                              ? 'bg-[#B91C1C] hover:bg-[#DC2626] text-white'
                              : 'gt-btn-orange'
                          }`}
                        >
                          {isTrash ? `Buang ${parsedQty}` : `Drop ${parsedQty}`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setQtyPrompt(null)}
                          className="px-2 py-1 rounded bg-[#09212F] hover:bg-[#11364C] text-[11px] font-semibold text-[#9EB7C5] cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                    {isTrash && (
                      <div className="flex items-center justify-between gap-2 text-[10px] leading-tight">
                        {selectedDef.isLock ? (
                          <span className="text-[#FCA5A5] font-semibold">
                            0 Gems · Blok Lock tidak menghasilkan Gems saat di-trash.
                          </span>
                        ) : supporterTier === 'none' ? (
                          <span className="text-[#FECACA]">
                            0 Gems · Player biasa tidak mendapat Gems. Upgrade{' '}
                            <button
                              type="button"
                              onClick={() => {
                                setQtyPrompt(null);
                                onOpenModal('shop');
                              }}
                              className="underline font-bold text-[#FDE047] cursor-pointer"
                            >
                              Supporter / Super Supporter
                            </button>{' '}
                            di Toko Gem!
                          </span>
                        ) : (
                          <span className="font-mono-num font-bold text-[#6EE7B7]">
                            +{gemRefund.toLocaleString('id-ID')} Gems{' '}
                            <span className="text-[#FDE047]">
                              [{supporterTier === 'super_supporter' ? 'SUPER SUPPORTER · 50% Rarity' : 'SUPPORTER · 25% Rarity'}]
                            </span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="flex flex-wrap items-center justify-between gap-2">
              {selectedGearDef ? (
                (() => {
                  const isEq = equippedGear[selectedGearDef.slot] === selectedGearDef.id;
                  const rStyle = getItemRarityStyle(selectedGearDef.rarity);
                  const statPills = formatWearableStatPills(selectedGearDef.stats);
                  const slotMeta = WEARABLE_SLOT_META.find((m) => m.slot === selectedGearDef.slot);
                  return (
                    <>
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className={`w-8 h-8 rounded flex items-center justify-center shrink-0 ${
                            isEq ? 'gt-slot-worn' : 'gt-slot'
                          }`}
                          style={{
                            borderColor: isEq ? '#FFE14D' : rStyle.borderColor,
                            boxShadow: `inset 0 0 8px ${rStyle.glowColor}`,
                          }}
                        >
                          <WearableIcon item={selectedGearDef} size={24} />
                        </div>
                        <div className="min-w-0 leading-tight">
                          <div className="font-bold text-[#FFE66D] truncate flex items-center gap-1.5">
                            <span>{selectedGearDef.name}</span>
                            {isEq && (
                              <span className="px-1 rounded-[3px] bg-[#FFE14D] border border-[#071B27] text-[8.5px] font-black text-[#1E1302]">
                                EQUIPPED
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] truncate" style={{ color: rStyle.textColor }}>
                            {rStyle.label} (R{selectedGearDef.rarity}) · {selectedGearDef.subtype === 'rod' ? 'Rod' : slotMeta?.shortLabel ?? selectedGearDef.slot}
                            {statPills.length > 0 && (
                              <span className="text-[#A7F3D0]"> · {statPills.join(' · ')}</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleEquipWearable?.(selectedGearDef.id)}
                          className={`${
                            isEq ? 'gt-btn-red' : 'gt-btn-green'
                          } px-3 py-1 rounded text-[11px] font-extrabold cursor-pointer whitespace-nowrap`}
                        >
                          {isEq ? 'Lepas (Unequip)' : 'Pakai (Equip)'}
                        </button>
                        {isEq && selectedGearDef.subtype === 'rod' && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectTool('rod', null);
                              onToggleInventoryExpanded();
                            }}
                            className="gt-btn-cyan px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer whitespace-nowrap"
                          >
                            Mancing
                          </button>
                        )}
                      </div>
                    </>
                  );
                })()
              ) : selectedDef && selectedSlot ? (
                <>
                  {(() => {
                    const selRarity = getItemRarityStyle(selectedDef.rarity);
                    return (
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className="w-8 h-8 gt-slot rounded flex items-center justify-center shrink-0 border-2"
                          style={{
                            borderColor: selRarity.borderColor,
                            boxShadow: `0 0 8px ${selRarity.glowColor}`,
                          }}
                        >
                          <BlockIcon blockId={selectedDef.id} size={22} />
                        </div>
                        <div className="min-w-0 leading-tight">
                          <div className="font-bold text-[#FEF08A] truncate">
                            {selectedDef.name}{' '}
                            <span className="font-mono-num text-white">x{selectedSlot.count}</span>
                          </div>
                          <div className="text-[10px] truncate" style={{ color: selRarity.textColor }}>
                            {selRarity.label} (R{selectedDef.rarity}) ·{' '}
                            <span className="text-[#BEEBF8]">
                              {selectedDef.seedOfWearable
                                ? 'Gear Seed (tanam & panen jadi Gear!)'
                                : selectedDef.isSeed
                                ? 'Seed (tanam/splice!)'
                                : selectedDef.isDoor
                                ? 'Door 1×1'
                                : selectedDef.isLock
                                ? 'Lock (0 Gem drop)'
                                : selectedDef.id === 19 || selectedDef.id === 96 || selectedDef.id === 145
                                ? 'Display (Wrench [E] pajang item!)'
                                : selectedDef.folder}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={onToggleInventoryExpanded}
                      className="gt-btn-cyan px-2.5 py-1 rounded text-[11px] font-extrabold cursor-pointer"
                    >
                      Pakai
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setQtyPrompt((cur) =>
                          cur?.mode === 'drop' && cur.blockId === selectedDef.id
                            ? null
                            : { mode: 'drop', blockId: selectedDef.id, value: '1' }
                        )
                      }
                      className="gt-btn-orange px-2.5 py-1 rounded text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowDownToLine className="w-3 h-3" />
                      <span>Drop</span>
                    </button>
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
                      onClick={() =>
                        setQtyPrompt((cur) =>
                          cur?.mode === 'trash' && cur.blockId === selectedDef.id
                            ? null
                            : { mode: 'trash', blockId: selectedDef.id, value: '1' }
                        )
                      }
                      aria-label={`Buang ${selectedDef.name}`}
                      className="gt-btn-red px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Trash</span>
                    </button>
                  </div>
                </>
              ) : selectedRodDef ? (
                (() => {
                  const isEq = equippedGear.hand === selectedRodDef.id;
                  const rStyle = getItemRarityStyle(selectedRodDef.rarity);
                  const statPills = formatWearableStatPills(selectedRodDef.stats);
                  return (
                    <>
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className="w-8 h-8 gt-slot rounded flex items-center justify-center shrink-0 border-2"
                          style={{
                            borderColor: isEq ? '#34D399' : rStyle.borderColor,
                            boxShadow: `0 0 8px ${rStyle.glowColor}`,
                          }}
                        >
                          <PixelRodIcon rodId={selectedRodDef.id} size={24} />
                        </div>
                        <div className="min-w-0 leading-tight">
                          <div className="font-bold text-[#FEF08A] truncate flex items-center gap-1.5">
                            <span>{selectedRodDef.name}</span>
                            {isEq && (
                              <span className="px-1 rounded bg-[#059669] text-[9px] font-mono-num font-extrabold text-white">
                                EQUIPPED
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] truncate" style={{ color: rStyle.textColor }}>
                            {rStyle.label} (R{selectedRodDef.rarity}) ·{' '}
                            <span className="text-[#BEEBF8]">
                              {statPills.length > 0 ? statPills.join(' · ') : 'Item Pancingan (Equip/Unequip)'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onToggleEquipWearable?.(selectedRodDef.id);
                          }}
                          className={`${
                            isEq ? 'gt-btn-orange' : 'gt-btn-green'
                          } px-3 py-1 rounded text-[11px] font-extrabold cursor-pointer`}
                        >
                          {isEq ? 'Lepas (Unequip)' : 'Pakai (Equip)'}
                        </button>
                        {isEq && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectTool('rod', null);
                              onToggleInventoryExpanded();
                            }}
                            className="gt-btn-cyan px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer"
                          >
                            Mancing
                          </button>
                        )}
                      </div>
                    </>
                  );
                })()
              ) : (
                <div className="text-[11px] text-[#CFF4FF] flex items-center justify-between w-full">
                  <span>
                    {toolMode === 'wrench'
                      ? 'Wrench aktif · Klik Display Box / Magplant / GAUT / Lock / Door / Sign / Pohon untuk edit.'
                      : toolMode === 'magplant_remote'
                      ? hud.activeRemote
                        ? `Magplant Remote (${hud.activeRemote.tx},${hud.activeRemote.ty}) · ${
                            hud.activeRemote.itemBlockId
                              ? getBlock(hud.activeRemote.itemBlockId)?.name ?? 'Item'
                              : 'Kosong'
                          } x${hud.activeRemote.itemCount} · Klik taruh / Pukul.`
                        : 'Magplant Remote aktif.'
                      : toolMode === 'rod'
                      ? `${activeEquippedRod?.name ?? 'Pancingan'} aktif · Klik blok Air (#36), lalu tarik saat muncul "! TARIK !".`
                      : 'Tarik pegangan atas atau 2x ketuk item/rod untuk langsung pakai atau lepas.'}
                  </span>
                  <button
                    type="button"
                    onClick={onToggleInventoryExpanded}
                    className="gt-btn-cyan px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer shrink-0 ml-2"
                  >
                    Tutup
                  </button>
                </div>
              )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ==================== COLLAPSED BOTTOM HOTBAR DOCK ==================== */
        <div
          data-testid="hud-hotbar"
          className={`fixed left-1/2 -translate-x-1/2 z-10 pointer-events-none flex flex-col items-center ${dockBottomClass} ${dockWidthClass}`}
        >
          {/* Contextual Door Enter Badge cleanly stacked above tool readout (Desktop) */}
          {hasEnterableDoor &&
            hud.nearbyDoor &&
            !showTouchControls &&
            hud.fishingState !== 'bite' &&
            hud.fishingState !== 'waiting' && (
              <div className="mb-1.5 pointer-events-auto">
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

          {/* Concise active item readout (hidden on short landscape to save sky space) */}
          {!isShortLandscape && (
            <div className="mb-0.5 text-[10.5px] font-semibold text-[#FFF7E1] gv-text-stroke whitespace-nowrap truncate max-w-full px-1">
              {toolMode === 'fist' &&
                (activeEquippedRod
                  ? `Fist + ${activeEquippedRod.name} [EQ] · Klik Air (#36) untuk mancing · [R] lepas`
                  : isPortrait
                  ? 'Fist · Pukul Blok'
                  : 'Fist · Hancurkan blok (Klik / Kanan)')}
              {toolMode === 'wrench' && 'Wrench · Magplant / GAUT / Display Box / Lock / Door / Sign'}
              {toolMode === 'magplant_remote' &&
                hud.activeRemote &&
                `Remote Magplant (${hud.activeRemote.tx},${hud.activeRemote.ty}) · ${
                  hud.activeRemote.itemBlockId
                    ? getBlock(hud.activeRemote.itemBlockId)?.name ?? `#${hud.activeRemote.itemBlockId}`
                    : 'Kosong'
                } x${hud.activeRemote.itemCount.toLocaleString('id-ID')} · Klik taruh / Pukul [T]`}
              {toolMode === 'rod' &&
                (hud.fishingState === 'bite'
                  ? 'IKAN MENGGIGIT! Klik / Tekan [R] sekarang!'
                  : hud.fishingState === 'waiting'
                  ? 'Menunggu ikan menyambar umpan...'
                  : `${activeEquippedRod?.name ?? dockRod?.name ?? 'Fishing Rod'} [EQ] · Klik Air (#36) · [R] lepas`)}
              {toolMode === 'block' &&
                selectedDef &&
                `${selectedDef.name} · ${getItemRarityStyle(selectedDef.rarity).label} R${selectedDef.rarity}${
                  selectedDef.isSeed ? ' · Seed' : selectedDef.isLock ? ' · Lock' : ''
                }`}
            </div>
          )}

          {/* Classic Growtopia Draggable Pull-Up Tab Handle */}
          <button
            type="button"
            tabIndex={-1}
            data-testid="gt-inventory-handle"
            onPointerDown={handleInventoryHandlePointerDown}
            onPointerMove={handleInventoryHandlePointerMove}
            onPointerUp={handleInventoryHandlePointerUp}
            onPointerCancel={handleInventoryHandlePointerUp}
            className="pointer-events-auto gt-handle px-4 py-0.5 rounded-t-lg text-[10.5px] font-display font-extrabold flex flex-col items-center gap-0.5 cursor-ns-resize touch-none select-none gv-text-stroke"
            aria-label="Tarik ke atas atau ketuk untuk buka tas inventory"
          >
            <span className="w-7 h-0.5 rounded-full bg-[#B8F1FF]/85 block" aria-hidden="true" />
            <span className="flex items-center gap-1">
              <ChevronUp className="w-3.5 h-3.5 text-[#FEF08A]" />
              <Backpack className="w-3 h-3 text-[#FEF08A]" />
              <span>Tas ({backpack.length})</span>
            </span>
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
              <GrowtopiaFistIcon className="w-5 h-5 sm:w-6 sm:h-6" />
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
              aria-label="Alat Wrench untuk edit display box, lock, pintu, sign & inspeksi"
              className={`relative ${slotSize} rounded flex items-center justify-center cursor-pointer shrink-0 transition-transform ${
                toolMode === 'wrench' ? 'gt-slot-active -translate-y-0.5' : 'gt-slot'
              }`}
            >
              <Wrench className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-[#7CE2F7]" />
              <span className="hidden sm:block absolute top-0.5 left-1 font-mono-num text-[8.5px] text-[#CFF4FF]">
                E
              </span>
            </button>

            {/* Block-style Equipable Fishing Rod item tile (click / [R] to Equip / Unequip!) */}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                if (hud.fishingState === 'bite') {
                  onStrikeFishing?.();
                } else if (dockRod && onToggleEquipWearable) {
                  onToggleEquipWearable(dockRod.id);
                } else {
                  onSelectTool(toolMode === 'rod' ? 'fist' : 'rod', null);
                }
              }}
              title={
                dockRod
                  ? `${dockRod.name} · ${activeEquippedRod ? 'Klik / [R] untuk lepas (Unequip)' : 'Klik / [R] untuk pakai (Equip)'}`
                  : 'Fishing Rod'
              }
              aria-label={
                activeEquippedRod
                  ? `Lepas ${activeEquippedRod.name}`
                  : `Pakai ${dockRod?.name ?? 'Fishing Rod'}`
              }
              style={
                dockRod && toolMode !== 'rod'
                  ? {
                      borderColor: activeEquippedRod
                        ? '#34D399'
                        : getItemRarityStyle(dockRod.rarity).borderColor,
                      boxShadow: activeEquippedRod
                        ? 'inset 0 0 8px rgba(52,211,153,0.45)'
                        : undefined,
                    }
                  : undefined
              }
              className={`relative ${slotSize} rounded flex items-center justify-center cursor-pointer shrink-0 transition-transform ${
                toolMode === 'rod' || Boolean(activeEquippedRod)
                  ? 'gt-slot-active -translate-y-0.5'
                  : 'gt-slot'
              } ${hud.fishingState === 'bite' ? 'ring-2 ring-[#FDE047] animate-pulse' : ''}`}
            >
              <PixelRodIcon rodId={dockRod?.id ?? 'rod_wood'} size={26} />
              <span className="hidden sm:block absolute top-0.5 left-1 font-mono-num text-[8.5px] text-[#CFF4FF]">
                R
              </span>
              {activeEquippedRod && (
                <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-[#059669] border border-[#071924] text-[7px] font-mono-num font-extrabold text-white leading-tight">
                  EQ
                </span>
              )}
            </button>

            {/* Linked Magplant 5000 Remote tool tile ([T]) */}
            {hud.activeRemote && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="hotbar-magplant-remote"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectTool(toolMode === 'magplant_remote' ? 'fist' : 'magplant_remote', null);
                }}
                title={`Magplant Remote (${hud.activeRemote.tx},${hud.activeRemote.ty}) · ${
                  hud.activeRemote.itemBlockId
                    ? getBlock(hud.activeRemote.itemBlockId)?.name ?? 'Item'
                    : 'Kosong'
                } x${hud.activeRemote.itemCount} · Tekan [T]`}
                aria-label="Magplant 5000 Remote"
                className={`relative ${slotSize} rounded flex items-center justify-center cursor-pointer shrink-0 transition-transform ${
                  toolMode === 'magplant_remote'
                    ? 'gt-slot-active -translate-y-0.5 ring-2 ring-[#38BDF8]'
                    : 'gt-slot border-[#38BDF8]/70'
                }`}
              >
                <Radio className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-[#38BDF8]" />
                <span className="hidden sm:block absolute top-0.5 left-1 font-mono-num text-[8.5px] text-[#CFF4FF]">
                  T
                </span>
                {hud.activeRemote.itemBlockId && (
                  <span className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded bg-[#071924]/90 border border-[#38BDF8]/60 flex items-center justify-center">
                    <BlockIcon blockId={hud.activeRemote.itemBlockId} size={11} />
                  </span>
                )}
                <span className="absolute bottom-0 right-0.5 font-mono-num font-bold text-[9px] text-[#6EE7B7] gv-text-stroke leading-none">
                  {hud.activeRemote.itemCount > 999
                    ? `${Math.floor(hud.activeRemote.itemCount / 1000)}k`
                    : hud.activeRemote.itemCount}
                </span>
              </button>
            )}

            <div className="h-7 w-px bg-[#071924] mx-0.5 shrink-0" aria-hidden="true" />

            {/* Quick square item slots with rarity borders */}
            {Array.from({ length: collapsedSlotCount }, (_, idx) => {
              const slot = hotbarSlots[idx];
              const def = slot ? getBlock(slot.blockId) : undefined;
              const isSelected = toolMode === 'block' && slot && selectedBlockId === slot.blockId;
              const seed = slot ? isSeedId(slot.blockId) : false;
              const rStyle = def ? getItemRarityStyle(def.rarity) : null;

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
                  style={
                    slot && def && !isSelected && rStyle
                      ? {
                          borderColor: rStyle.borderColor,
                          boxShadow:
                            def.rarity > 25 ? `inset 0 0 7px ${rStyle.glowColor}` : undefined,
                        }
                      : undefined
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
                  <GrowtopiaFistIcon className="w-6.5 h-6.5" />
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
