import { useState } from 'react';
import {
  Check,
  CloudUpload,
  DoorOpen,
  Gamepad2,
  Home,
  RotateCcw,
  Settings,
  Shirt,
  Smartphone,
  Sparkles,
  Terminal,
  UserCheck,
  UserPlus,
  X,
  ZoomIn,
} from 'lucide-react';
import type { HudSnapshot, Role } from '../game/types';
import type { VfxQuality } from '../game/wearables';
import { ROLE_META } from '../game/roles';

export type TouchControlMode = 'auto' | 'on' | 'off';

interface PauseModalProps {
  hud: HudSnapshot;
  gems: number;
  displayName: string;
  role: Role;
  isGuest: boolean;
  isCloudSynced: boolean;
  muted: boolean;
  showMinimap: boolean;
  touchMode: TouchControlMode;
  vfxQuality: VfxQuality;
  cameraZoom: number;
  onToggleMute: () => void;
  onToggleMinimap: () => void;
  onChangeTouchMode: (mode: TouchControlMode) => void;
  onChangeVfxQuality: (q: VfxQuality) => void;
  onChangeCameraZoom: (z: number) => void;
  onRespawn: () => void;
  onCreateGrowId: () => void;
  onOpenGear: () => void;
  onOpenTermuxGuide: () => void;
  onOpenNativeApp: () => void;
  onExitWorld: () => void;
  onSaveCloud: () => void;
  onReturnTitle: () => void;
  onClose: () => void;
}

const ZOOM_PRESETS = [
  { label: '1.15x Luas', value: 1.15 },
  { label: '1.45x Normal', value: 1.45 },
  { label: '1.75x Dekat', value: 1.75 },
] as const;

const VFX_PRESETS: Array<{ label: string; value: VfxQuality }> = [
  { label: 'Ringan', value: 'low' },
  { label: 'Normal', value: 'normal' },
  { label: 'Maksimal', value: 'max' },
];

const TOUCH_PRESETS: Array<{ label: string; value: TouchControlMode }> = [
  { label: 'Auto', value: 'auto' },
  { label: 'Aktif', value: 'on' },
  { label: 'Mati', value: 'off' },
];

/**
 * Classic Growtopia ESC / Action Menu:
 * Translucent sky-teal bordered dialog with bold yellow stroked header
 * and stacked two-tone glossy buttons (Respawn, Options, Get a GrowID,
 * Dress Up / Gear, Exit World, Back to Game).
 */
export function PauseModal({
  hud,
  gems,
  displayName,
  role,
  isGuest,
  isCloudSynced,
  muted,
  showMinimap,
  touchMode,
  vfxQuality,
  cameraZoom,
  onToggleMute,
  onToggleMinimap,
  onChangeTouchMode,
  onChangeVfxQuality,
  onChangeCameraZoom,
  onRespawn,
  onCreateGrowId,
  onOpenGear,
  onOpenTermuxGuide,
  onOpenNativeApp,
  onExitWorld,
  onSaveCloud,
  onReturnTitle,
  onClose,
}: PauseModalProps) {
  const [showSettings, setShowSettings] = useState(false);
  const roleMeta = ROLE_META[role];

  return (
    <div
      className="fixed inset-0 z-40 bg-[rgba(4,16,26,0.62)] flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="gt-dialog w-full max-w-[390px] max-h-[92vh] overflow-y-auto gv-scroll rounded-lg flex flex-col overflow-hidden">
        {/* Classic Growtopia Dialog Header Bar */}
        <div className="gt-header px-4 py-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2
              id="pause-title"
              className="font-display font-black text-xl tracking-wide text-[#FFE66D] gt-title-stroke leading-none"
            >
              {showSettings ? 'Options' : 'Menu'}
            </h2>
            <p className="text-[11px] text-[#CFF4FF] mt-1 truncate font-medium">
              <span className="font-bold text-white gv-text-stroke">{hud.worldName}</span>
              <span className="mx-1.5 opacity-65" aria-hidden="true">·</span>
              <span>{hud.isLocked ? `Locked (${hud.ownerName})` : 'Open World'}</span>
              <span className="mx-1.5 opacity-65" aria-hidden="true">·</span>
              <span style={{ color: roleMeta.nameColor }} className="font-bold">
                {displayName}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup menu"
            className="gt-btn-red w-8 h-8 rounded-md flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {/* Clean unboxed single-line stats bar (classic Growtopia info strip) */}
          <div className="gt-subpanel rounded-md px-3 py-1.5 flex items-center justify-between text-[11px] font-mono-num text-[#E4F8FF]">
            <span>
              Gems:{' '}
              <strong className="text-[#6EE7B7]">
                {Math.round(gems).toLocaleString('id-ID')}
              </strong>
            </span>
            <span className="opacity-45" aria-hidden="true">|</span>
            <span>
              Broken: <strong className="text-[#FFE66D]">{hud.blocksBroken}</strong>
            </span>
            <span className="opacity-45" aria-hidden="true">|</span>
            <span>
              Placed: <strong className="text-[#87ECFF]">{hud.blocksPlaced}</strong>
            </span>
          </div>

          {showSettings ? (
            /* ── CLASSIC GROWTOPIA OPTIONS CHECKBOXES & TOGGLES ── */
            <div className="space-y-3">
              <div className="gt-subpanel rounded-md p-3 space-y-3">
                {/* Growtopia-style square checkbox rows */}
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="w-full flex items-center justify-between gap-3 py-1 text-left cursor-pointer group"
                >
                  <span className="text-xs font-bold text-white gv-text-stroke">
                    Sound Effects &amp; Audio
                  </span>
                  <span
                    className={`w-6 h-6 rounded border-2 border-[#071924] flex items-center justify-center shrink-0 transition-colors ${
                      !muted
                        ? 'bg-[#2BC866] text-white shadow-[inset_0_1px_0_#C7FAD7]'
                        : 'bg-[#082231] text-transparent shadow-[inset_0_2px_0_rgba(0,0,0,0.5)]'
                    }`}
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                  </span>
                </button>

                <div className="h-px bg-[#87ECFF]/20" />

                <button
                  type="button"
                  onClick={onToggleMinimap}
                  className="w-full flex items-center justify-between gap-3 py-1 text-left cursor-pointer group"
                >
                  <span className="text-xs font-bold text-white gv-text-stroke">
                    Show World Minimap
                  </span>
                  <span
                    className={`w-6 h-6 rounded border-2 border-[#071924] flex items-center justify-center shrink-0 transition-colors ${
                      showMinimap
                        ? 'bg-[#2BC866] text-white shadow-[inset_0_1px_0_#C7FAD7]'
                        : 'bg-[#082231] text-transparent shadow-[inset_0_2px_0_rgba(0,0,0,0.5)]'
                    }`}
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                  </span>
                </button>

                <div className="h-px bg-[#87ECFF]/20" />

                {/* Touch Controls */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#CFF4FF]">
                    <Gamepad2 className="w-3.5 h-3.5 text-[#87ECFF]" />
                    <span>Touch Controls (HP / Termux)</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {TOUCH_PRESETS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onChangeTouchMode(opt.value)}
                        className={`py-1.5 rounded text-[11px] font-extrabold cursor-pointer whitespace-nowrap ${
                          touchMode === opt.value
                            ? 'gt-btn-orange'
                            : 'gt-slot text-[#DDF7FF] hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dramatic VFX Intensity */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#CFF4FF]">
                    <Sparkles className="w-3.5 h-3.5 text-[#FFE66D]" />
                    <span>Dramatic VFX (Aura &amp; Flash)</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {VFX_PRESETS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onChangeVfxQuality(opt.value)}
                        className={`py-1.5 rounded text-[11px] font-extrabold cursor-pointer whitespace-nowrap ${
                          vfxQuality === opt.value
                            ? 'gt-btn-cyan gv-text-stroke'
                            : 'gt-slot text-[#DDF7FF] hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Camera Zoom */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#CFF4FF]">
                    <ZoomIn className="w-3.5 h-3.5 text-[#6EE7B7]" />
                    <span>Camera Zoom</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ZOOM_PRESETS.map((opt) => {
                      const active = Math.abs(cameraZoom - opt.value) < 0.08;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => onChangeCameraZoom(opt.value)}
                          className={`py-1.5 rounded text-[11px] font-extrabold cursor-pointer whitespace-nowrap ${
                            active
                              ? 'gt-btn-green'
                              : 'gt-slot text-[#DDF7FF] hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className="gt-btn-cyan py-2.5 px-3 rounded-md font-display font-extrabold text-sm gv-text-stroke cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="gt-btn-orange py-2.5 px-3 rounded-md font-display font-extrabold text-sm cursor-pointer"
                >
                  OK
                </button>
              </div>
            </div>
          ) : (
            /* ── AUTHENTIC STACKED GROWTOPIA ACTION BUTTONS ── */
            <div className="space-y-2">
              <button
                type="button"
                onClick={onRespawn}
                className="gt-btn-cyan w-full py-2.5 px-4 rounded-md font-display font-extrabold text-[15px] tracking-wide gv-text-stroke flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>Respawn</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="gt-btn-cyan w-full py-2.5 px-4 rounded-md font-display font-extrabold text-[15px] tracking-wide gv-text-stroke flex items-center justify-center gap-2 cursor-pointer"
              >
                <Settings className="w-4 h-4 shrink-0" />
                <span>Options</span>
              </button>

              <button
                type="button"
                onClick={onOpenGear}
                className="gt-btn-cyan w-full py-2.5 px-4 rounded-md font-display font-extrabold text-[15px] tracking-wide gv-text-stroke flex items-center justify-center gap-2 cursor-pointer"
              >
                <Shirt className="w-4 h-4 text-[#FFE66D] shrink-0" />
                <span>Customize Gear</span>
              </button>

              <button
                type="button"
                onClick={onCreateGrowId}
                className="gt-btn-green w-full py-2.5 px-4 rounded-md font-display font-extrabold text-[15px] tracking-wide flex items-center justify-center gap-2 cursor-pointer"
              >
                {isGuest ? (
                  <UserPlus className="w-4 h-4 shrink-0" />
                ) : (
                  <UserCheck className="w-4 h-4 shrink-0" />
                )}
                <span className="truncate">
                  {isGuest ? 'Get a GrowID' : `GrowID: ${displayName}`}
                </span>
              </button>

              <button
                type="button"
                onClick={onExitWorld}
                className="gt-btn-red w-full py-2.5 px-4 rounded-md font-display font-extrabold text-[15px] tracking-wide flex items-center justify-center gap-2 cursor-pointer"
              >
                <DoorOpen className="w-4 h-4 shrink-0" />
                <span>Exit World</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="gt-btn-orange w-full py-2.5 px-4 rounded-md font-display font-extrabold text-[15px] tracking-wide flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Back to Game</span>
              </button>

              {/* Slim secondary utility row */}
              <div className="pt-2 border-t border-[#87ECFF]/30 grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={onSaveCloud}
                  className="gv-btn-slate py-1.5 px-2 rounded text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Simpan World"
                >
                  <CloudUpload className="w-3.5 h-3.5 text-[#6EE7B7] shrink-0" />
                  <span>{isCloudSynced ? 'Cloud' : 'Save'}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenNativeApp}
                  className="gv-btn-slate py-1.5 px-2 rounded text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Install Standalone PWA & APK Guide"
                >
                  <Smartphone className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                  <span>App</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenTermuxGuide}
                  className="gv-btn-slate py-1.5 px-2 rounded text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Panduan Server Termux Open World"
                >
                  <Terminal className="w-3.5 h-3.5 text-[#87ECFF] shrink-0" />
                  <span>Termux</span>
                </button>
                <button
                  type="button"
                  onClick={onReturnTitle}
                  className="gv-btn-slate py-1.5 px-2 rounded text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Kembali ke Title"
                >
                  <Home className="w-3.5 h-3.5 text-[#FFE66D] shrink-0" />
                  <span>Title</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
